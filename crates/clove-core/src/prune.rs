//! Which clones are done: their pull request is merged and nothing on them is
//! missing from the base. Squash merges leave no ancestry, so the proof is the
//! PR's head commit from GitHub (via `gh`), not `git branch --merged`.

use crate::absorbed::Grade;
use crate::git;
use crate::history::By;
use crate::repo::{CloneInfo, Clove, read_json, write_json};
use crate::util::now_unix;
use crate::worktrees::OtherWorktree;
use anyhow::Result;
use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;
use std::path::{Path, PathBuf};

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum PrState {
    Open,
    Merged,
    Closed,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Pr {
    pub number: u32,
    pub state: PrState,
    pub head_oid: String,
    pub title: String,
    pub url: String,
    /// Open PRs only: failing checks, review asking for changes, conflicts.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub attention: Option<crate::attention::Attention>,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum Verdict {
    /// Merged, nothing left that the base lacks, no local changes.
    Prune,
    /// Merged, but something would be lost: commits after the merge, or edits.
    Review,
    Keep,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MergeCheck {
    pub clone: String,
    pub branch: Option<String>,
    pub head: Option<String>,
    pub pr: Option<Pr>,
    pub verdict: Verdict,
    pub reason: String,
    /// Merged and clean, but younger than `prune.min_age`: kept until this
    /// unix time, and listed by cleanup with the reason.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub held_until: Option<u64>,
    /// What removing it frees, as last measured.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub own_bytes: Option<u64>,
}

/// A plain git worktree (not a clone) judged the same way: `Prune` means
/// `git worktree remove` loses nothing.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct WorktreeCheck {
    pub name: String,
    pub path: PathBuf,
    pub branch: Option<String>,
    pub head: Option<String>,
    pub pr: Option<Pr>,
    pub verdict: Verdict,
    pub reason: String,
}

/// How often the service's PR watcher asks GitHub.
pub const PR_TICK_SECS: u64 = 60;
/// Without a live watcher, how long an open app or TUI trusts the last check.
pub const PR_UI_SECS: u64 = 300;

/// The PR watcher's own state, next to the prune cache.
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct PrWatch {
    pub ticked_at: u64,
    /// `prune.auto` at that tick: merged clones go on their own.
    #[serde(default)]
    pub auto_prune: bool,
}

impl PrWatch {
    /// Ticked recently enough that a UI can rely on it instead of asking GitHub.
    pub fn live(&self) -> bool {
        now_unix().saturating_sub(self.ticked_at) < 3 * PR_TICK_SECS
    }
}

/// Last check, so `clove ls` can show PRs without asking GitHub.
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct PruneCache {
    pub checked_at: u64,
    pub checks: Vec<MergeCheck>,
    #[serde(default)]
    pub worktrees: Vec<WorktreeCheck>,
}

/// Clones and plain worktrees from one PR check.
#[derive(Debug, Clone, Default, Serialize)]
pub struct Checks {
    pub clones: Vec<MergeCheck>,
    pub worktrees: Vec<WorktreeCheck>,
    /// GitHub could not be asked; only local proofs counted.
    pub warning: Option<String>,
}

/// What cleanup found and, when applied, did: leftovers from interrupted
/// runs, merged clones and merged plain worktrees.
#[derive(Debug, Clone, Default, Serialize)]
pub struct Cleanup {
    /// When GitHub was asked (unix seconds); None when this is the last check
    /// replayed from the cache, without a fresh one.
    pub checked_at: Option<u64>,
    pub leftovers: Vec<String>,
    pub checks: Vec<MergeCheck>,
    pub worktrees: Vec<WorktreeCheck>,
    /// GitHub could not be asked; only local proofs counted.
    pub warning: Option<String>,
    /// Local branches no worktree has checked out, judged on content. Only
    /// listed: cleanup never deletes them, the user picks (see
    /// [`Clove::remove_branches`]).
    #[serde(default)]
    pub branches: Vec<crate::BranchCheck>,
    pub removed: Vec<String>,
    pub removed_worktrees: Vec<PathBuf>,
    /// Merged ones that could not be removed, with why.
    pub kept: Vec<String>,
    /// Clones something holds: marked to go once free, or kept by this
    /// cleanup because their volume was busy. Each one at most once.
    pub busy: Vec<BusyClone>,
}

/// A clone cleanup can't remove while something uses it.
#[derive(Debug, Clone, Default, Serialize, PartialEq, Eq)]
pub struct BusyClone {
    pub clone: String,
    pub holders: Vec<crate::Holder>,
    /// [`crate::busy_reason`] of the holders.
    pub reason: String,
    /// Marked to go on its own once nothing uses it.
    pub pending: bool,
}

/// How far a PR check is, for a UI to show while it waits.
#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
#[serde(tag = "stage", rename_all = "snake_case")]
pub enum CheckProgress {
    /// One request to GitHub for this many branches is on its way.
    GitHub { branches: usize },
    /// GitHub answered; `total` merged clones and worktrees get a look for
    /// uncommitted changes and commits after their PR.
    Local { done: usize, total: usize },
}

impl CheckProgress {
    /// One line for a terminal: "asking GitHub about 13 branches".
    pub fn describe(&self) -> String {
        let s = |n: usize| if n == 1 { "" } else { "s" };
        match *self {
            Self::GitHub { branches } => format!(
                "asking GitHub about {branches} branch{}",
                if branches == 1 { "" } else { "es" }
            ),
            Self::Local { done, total } => format!(
                "checking {total} merged clone{} for changes, {done} of {total}",
                s(total)
            ),
        }
    }
}

/// A progress callback that ignores everything.
pub fn no_progress(_: CheckProgress) {}

impl Clove {
    /// Finds leftovers and merged clones and worktrees. `apply` removes the
    /// leftovers and every `Prune` one, with its branch; a failure becomes a
    /// warning and a `kept` line. Shared by the TUI and the app.
    pub fn cleanup(&self, apply: bool, r: &dyn crate::events::Reporter) -> Result<Cleanup> {
        self.cleanup_with(apply, r, &no_progress)
    }

    /// [`Clove::cleanup`], telling `progress` how the PR check goes. A
    /// listing scans for leftovers while GitHub answers.
    pub fn cleanup_with(
        &self,
        apply: bool,
        r: &dyn crate::events::Reporter,
        progress: &(dyn Fn(CheckProgress) + Sync),
    ) -> Result<Cleanup> {
        let (leftovers, checks, branches) = if apply {
            (
                self.gc(true)?,
                self.all_merge_checks_with(true, progress, None)?,
                vec![],
            )
        } else {
            std::thread::scope(|s| {
                let gc = s.spawn(|| self.gc(false));
                let branches = s.spawn(|| self.branch_checks());
                let checks = self.all_merge_checks_with(true, progress, None);
                let gc = gc.join().map_err(|_| anyhow::anyhow!("leftover scan panicked"))?;
                // A failed branch check leaves the section empty, not the cleanup.
                let branches = branches.join().ok().and_then(Result::ok).unwrap_or_default();
                anyhow::Ok((gc?, checks?, branches))
            })?
        };
        let mut out = Cleanup {
            checked_at: Some(now_unix()),
            leftovers,
            checks: checks.clones,
            worktrees: checks.worktrees,
            warning: checks.warning,
            branches,
            ..Default::default()
        };
        if !apply {
            self.add_pending(&mut out);
            return Ok(out);
        }
        for m in out.checks.iter().filter(|m| m.verdict == Verdict::Prune) {
            let opts = prune_options(By::Prune, &m.reason);
            match self.remove(&m.clone, &opts, r) {
                Ok(()) => out.removed.push(m.clone.clone()),
                Err(e) => {
                    let why = match crate::Refusal::of(&e) {
                        Some(busy @ crate::Refusal::Busy { holders, .. }) => {
                            out.busy.push(BusyClone {
                                clone: m.clone.clone(),
                                holders: holders.clone(),
                                reason: busy.reason(),
                                pending: false,
                            });
                            busy.reason()
                        }
                        _ => crate::user_message(&e),
                    };
                    let msg = format!("kept {}: {why}", m.clone);
                    r.event(crate::events::Event::Warn { message: msg.clone() });
                    out.kept.push(msg);
                }
            }
        }
        let (removed, kept) = self.remove_merged_worktrees(&out.worktrees, r);
        out.removed_worktrees = removed;
        out.kept.extend(kept);
        self.add_pending(&mut out);
        Ok(out)
    }

    /// Clones marked to go once free become `busy` entries, with who holds
    /// them, instead of leftover lines.
    fn add_pending(&self, out: &mut Cleanup) {
        let pending = self.pending_removals();
        out.leftovers
            .retain(|l| !pending.iter().any(|n| *l == crate::ops::pending_action(n)));
        for n in pending {
            match out.busy.iter_mut().find(|b| b.clone == n) {
                Some(b) => b.pending = true,
                None => {
                    let holders = self.holders(&n);
                    out.busy.push(BusyClone {
                        reason: crate::busy_reason(&holders),
                        clone: n,
                        holders,
                        pending: true,
                    });
                }
            }
        }
    }

    /// With `prune.auto` on: removes the clones a fresh check proves merged
    /// and clean, unless something has them open, git saw activity in them
    /// within [`AUTO_IDLE_SECS`], or the clone is younger than
    /// `prune.min_age` (the check itself keeps those). Never mounts a clone to look inside, never
    /// touches plain worktrees, and does nothing when GitHub can't be asked.
    /// Each removal lands in the history.
    pub fn auto_prune(&self, r: &dyn crate::events::Reporter) -> Result<Vec<String>> {
        if !self.config.prune.auto {
            return Ok(vec![]);
        }
        let (checks, warning) = self.merge_checks(false)?;
        if warning.is_some() {
            return Ok(vec![]);
        }
        Ok(self.auto_prune_checks(&checks, r))
    }

    /// The removal half of [`Clove::auto_prune`], on checks already made.
    pub fn auto_prune_checks(&self, checks: &[MergeCheck], r: &dyn crate::events::Reporter) -> Vec<String> {
        let now = crate::util::now_unix();
        let mut removed = vec![];
        for m in checks.iter().filter(|m| m.verdict == Verdict::Prune) {
            if !matches!(self.clone_meta(&m.clone), Ok(Some(_))) {
                continue;
            }
            if now.saturating_sub(self.last_activity(&m.clone)) < AUTO_IDLE_SECS {
                continue;
            }
            // Something holding it (often a TUI's or the app's watcher, which
            // lets go once it is marked) defers it to the remove-pending waiter.
            let opts = prune_options(By::AutoPrune, &m.reason);
            match self.remove_or_defer(&m.clone, &opts, r) {
                Ok(crate::ops::Removal::Removed) => removed.push(m.clone.clone()),
                Ok(crate::ops::Removal::WhenFree(_)) => {}
                Err(e) => r.event(crate::events::Event::Warn {
                    message: format!("auto-prune kept {}: {e:#}", m.clone),
                }),
            }
        }
        removed
    }

    /// Newest of: clone creation, and git's own files for it (index, HEAD,
    /// reflog), which change on every commit, checkout or staged edit.
    pub(crate) fn last_activity(&self, name: &str) -> u64 {
        let admin = self.clone_admin(name);
        let mtime = |p: std::path::PathBuf| {
            std::fs::metadata(p)
                .and_then(|m| m.modified())
                .ok()
                .and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok())
                .map_or(0, |d| d.as_secs())
        };
        [
            mtime(self.clone_dir(name)),
            mtime(admin.join("index")),
            mtime(admin.join("HEAD")),
            mtime(admin.join("logs").join("HEAD")),
        ]
        .into_iter()
        .max()
        .unwrap_or(0)
    }

    fn prune_cache_path(&self) -> std::path::PathBuf {
        self.state.join("prune.json")
    }

    pub fn prune_cache(&self) -> Option<PruneCache> {
        read_json(&self.prune_cache_path()).ok().flatten()
    }

    /// The last check as a cleanup listing, for a UI to show at once while a
    /// fresh one runs: no leftovers, and only clones that still exist.
    pub fn cleanup_cached(&self) -> Option<Cleanup> {
        let c = self.prune_cache()?;
        let names = self.clone_names().unwrap_or_default();
        Some(Cleanup {
            checked_at: Some(c.checked_at),
            checks: c
                .checks
                .into_iter()
                .filter(|m| names.contains(&m.clone))
                .collect(),
            worktrees: c.worktrees.into_iter().filter(|w| w.path.exists()).collect(),
            branches: self.branch_checks_cached().map(|(_, b)| b).unwrap_or_default(),
            ..Default::default()
        })
    }

    fn pr_watch_path(&self) -> std::path::PathBuf {
        self.state.join("pr-watch.json")
    }

    /// What the service's PR watcher last saw, if it runs for this repo.
    pub fn pr_watch(&self) -> Option<PrWatch> {
        read_json(&self.pr_watch_path()).ok().flatten()
    }

    /// PR checks for an open app or TUI: the cache while the service's
    /// watcher is live or the last check is under [`PR_UI_SECS`] old (another
    /// UI may have made it), a fresh GitHub check otherwise or with `force`.
    pub fn pr_checks_for_ui(&self, force: bool) -> Result<Vec<MergeCheck>> {
        if force {
            return Ok(self.merge_checks(false)?.0);
        }
        let watched = crate::service::watches_prs() && self.pr_watch().is_some_and(|w| w.live());
        let recent = |c: &PruneCache| now_unix().saturating_sub(c.checked_at) < PR_UI_SECS;
        if let Some(c) = self.prune_cache().filter(|c| watched || recent(c)) {
            return Ok(c.checks);
        }
        Ok(self.merge_checks(false)?.0)
    }

    /// One tick of the service's PR watcher: one GitHub query for every
    /// clone and worktree branch (none when there are none), so opened,
    /// merged and closed PRs show up within [`PR_TICK_SECS`]. With
    /// `prune.auto` on, removes what the check proves merged; with
    /// `mount.idle_after` set, unmounts idle clones first.
    pub fn watch_prs(&self, r: &dyn crate::events::Reporter) -> Result<Vec<String>> {
        let _ = write_json(
            &self.pr_watch_path(),
            &PrWatch {
                ticked_at: now_unix(),
                auto_prune: self.config.prune.auto,
            },
        );
        self.expire_trash();
        let unmounted = self.unmount_idle(r);
        if !unmounted.is_empty() {
            r.event(crate::events::Event::Info {
                message: format!("unmounted idle {}", unmounted.join(", ")),
            });
        }
        if self.config.prune.auto {
            return self.auto_prune(r);
        }
        self.merge_checks(false)?;
        Ok(vec![])
    }

    /// Classifies every clone. With `mount`, unmounted clones are mounted for a
    /// moment to check for local edits; without, they land in review.
    /// Returns the checks and a warning when GitHub could not be asked (then
    /// only local proofs count, and nothing is called merged without one).
    pub fn merge_checks(&self, mount: bool) -> Result<(Vec<MergeCheck>, Option<String>)> {
        let c = self.all_merge_checks(mount)?;
        Ok((c.clones, c.warning))
    }

    /// [`Clove::merge_checks`] plus the repo's plain git worktrees, in the
    /// same GitHub request. Both land in the prune cache.
    pub fn all_merge_checks(&self, mount: bool) -> Result<Checks> {
        self.all_merge_checks_with(mount, &no_progress, None)
    }

    /// [`Clove::all_merge_checks`], telling `progress` how it goes.
    /// `min_age_secs` overrides `prune.min_age` for this check only
    /// (`clove prune --min-age`): a clone younger than it is kept even when
    /// its PR merged. An override is not saved to the prune cache, so
    /// `clove ls` and auto-prune keep judging by the config.
    pub fn all_merge_checks_with(
        &self,
        mount: bool,
        progress: &(dyn Fn(CheckProgress) + Sync),
        min_age_secs: Option<u64>,
    ) -> Result<Checks> {
        let (min_age, source) = match min_age_secs {
            Some(secs) => (secs, "--min-age"),
            None => (self.config.prune.min_age_secs, "prune.min_age"),
        };
        let checks = self.checks_core(mount, progress, min_age, source, |asks| self.ask_forge(asks))?;
        if min_age_secs.is_none() {
            self.save_checks(&checks);
        }
        Ok(checks)
    }

    /// PRs for (key, branch) pairs from the forge, or a warning saying why not.
    fn ask_forge(&self, asks: &[(String, String)]) -> (BTreeMap<String, Pr>, Option<String>) {
        let forge = match crate::forge::detect(&self.root, &self.config.base) {
            Ok(f) => f,
            Err(why) => {
                return (
                    BTreeMap::new(),
                    Some(format!("{why}: squash-merged PRs can't be detected")),
                );
            }
        };
        match forge.lookup_prs(asks) {
            Ok(p) => (p, None),
            Err(e) => (
                BTreeMap::new(),
                Some(format!(
                    "{} lookup failed, so only local proofs count: {e:#}",
                    forge.name()
                )),
            ),
        }
    }

    /// [`Clove::all_merge_checks`] with the PR lookup given: (clone name or
    /// worktree key, branch) pairs in, PRs by key and a warning out.
    pub fn merge_checks_with(
        &self,
        mount: bool,
        lookup: impl FnOnce(&[(String, String)]) -> (BTreeMap<String, Pr>, Option<String>),
    ) -> Result<Checks> {
        let checks = self.checks_core(
            mount,
            &no_progress,
            self.config.prune.min_age_secs,
            "prune.min_age",
            lookup,
        )?;
        self.save_checks(&checks);
        Ok(checks)
    }

    fn save_checks(&self, c: &Checks) {
        let _ = write_json(
            &self.prune_cache_path(),
            &PruneCache {
                checked_at: now_unix(),
                checks: c.clones.clone(),
                worktrees: c.worktrees.clone(),
            },
        );
    }

    /// The check itself, without saving it. Branches come from git's files
    /// (no status, no sizes), GitHub is asked once, and only what a PR (or a
    /// detached head) could let go gets a closer look: mounted if `mount`
    /// asks, checked for changes, measured. Those run a few at a time.
    pub(crate) fn checks_core(
        &self,
        mount: bool,
        progress: &(dyn Fn(CheckProgress) + Sync),
        min_age_secs: u64,
        min_age_source: &str,
        lookup: impl FnOnce(&[(String, String)]) -> (BTreeMap<String, Pr>, Option<String>),
    ) -> Result<Checks> {
        let infos = self
            .clone_names()?
            .iter()
            .map(|n| self.info_bare(n))
            .collect::<Result<Vec<_>>>()?;
        let others = self.other_worktrees(false).unwrap_or_default();
        let base_short = self
            .config
            .base
            .split_once('/')
            .map_or(self.config.base.as_str(), |(_, b)| b);
        let mut asks: Vec<(String, String)> = infos
            .iter()
            .filter_map(|i| Some((i.name.clone(), i.branch.clone()?)))
            .collect();
        // A worktree on the base branch has no PR of its own.
        asks.extend(others.iter().filter_map(|w| {
            let b = w.branch.clone().filter(|b| b != base_short)?;
            Some((wt_key(&w.path), b))
        }));
        if !asks.is_empty() {
            progress(CheckProgress::GitHub { branches: asks.len() });
        }
        let (prs, warning) = lookup(&asks);
        // Uncommitted changes only matter where a PR (or a detached head
        // already in the base) would let it go: ask git there only.
        let candidate = |key: &str, branch: &Option<String>| match prs.get(key) {
            Some(p) => p.state == PrState::Merged,
            None => branch.is_none(),
        };
        // Plain worktrees are few, and with no merged PR their content can
        // still prove them done: each gets a closer look.
        let total = infos.iter().filter(|i| candidate(&i.name, &i.branch)).count() + others.len();
        progress(CheckProgress::Local { done: 0, total });
        let done = std::sync::atomic::AtomicUsize::new(0);
        let tick = || {
            let done = done.fetch_add(1, std::sync::atomic::Ordering::Relaxed) + 1;
            progress(CheckProgress::Local { done, total });
        };
        let checks = crate::util::par_map(&infos, LOCAL_CHECKS, |i| {
            let pr = prs.get(&i.name).cloned();
            if !candidate(&i.name, &i.branch) {
                return self.classify(i, pr, min_age_secs, min_age_source);
            }
            let i = self.closer_look(i, mount);
            let m = self.classify(&i, pr, min_age_secs, min_age_source);
            tick();
            m
        });
        let worktrees = crate::util::par_map(&others, LOCAL_CHECKS, |w| {
            let pr = prs.get(&wt_key(&w.path)).cloned();
            let mut w = w.clone();
            self.fill_status(&mut w);
            let m = self.classify_worktree(&w, pr);
            tick();
            m
        });
        Ok(Checks {
            clones: checks,
            worktrees,
            warning,
        })
    }

    /// A clone a PR may let go: its status and size. With `mount`, an
    /// unmounted one is mounted for a moment; without, it stays unknown.
    fn closer_look(&self, i: &CloneInfo, mount: bool) -> CloneInfo {
        if i.mounted {
            return self.info_live(&i.name).unwrap_or_else(|_| i.clone());
        }
        if !mount {
            return self.info(&i.name, false).unwrap_or_else(|_| i.clone());
        }
        let _ = self.mount_inner(&i.name, false);
        let out = self.info_live(&i.name).unwrap_or_else(|_| i.clone());
        let _ = self.unmount_inner(&i.name, false, false);
        out
    }

    /// A plain worktree goes on a merged PR's proof or, without one, when its
    /// content is all in the base (see [`crate::absorbed`]). An open PR keeps
    /// it; so do uncommitted changes, even ones the base already has, which
    /// the reason then says.
    pub(crate) fn classify_worktree(&self, w: &OtherWorktree, pr: Option<Pr>) -> WorktreeCheck {
        let mk = |verdict, reason: String, pr: Option<Pr>| WorktreeCheck {
            name: w.name.clone(),
            path: w.path.clone(),
            branch: w.branch.clone(),
            head: w.head.clone(),
            pr,
            verdict,
            reason,
        };
        if w.missing {
            return mk(Verdict::Keep, "folder is gone".into(), pr);
        }
        let Some(head) = w.head.clone() else {
            return mk(Verdict::Keep, "no commit".into(), pr);
        };
        let base = &self.config.base;
        let by_pr = match &pr {
            Some(p) if p.state == PrState::Merged => Some(merged_proof(&self.root, base, &head, p)),
            Some(p) if p.state == PrState::Open => return mk(Verdict::Keep, pr_word(p), pr),
            _ => None,
        };
        let proven = match by_pr {
            Some(Ok(r)) => r,
            by_pr => match crate::absorbed::judge(&self.root, base, &head) {
                Ok(a) => match a.grade {
                    Grade::Exact => a.proof,
                    Grade::Empty if w.branch.is_none() => format!("detached, nothing {base} lacks"),
                    Grade::Likely => {
                        return mk(Verdict::Review, format!("likely in {base}: {}", a.proof), pr);
                    }
                    _ => {
                        let why = match (by_pr, &pr) {
                            (Some(Err(r)), _) => r,
                            (_, Some(p)) => format!("{}; {}", pr_word(p), a.proof),
                            (_, None) if a.grade == Grade::Empty => "no commits of its own".into(),
                            (_, None) => a.proof,
                        };
                        return mk(Verdict::Keep, why, pr);
                    }
                },
                Err(_) => {
                    let why = match (by_pr, &pr) {
                        (Some(Err(r)), _) => r,
                        (_, Some(p)) => pr_word(p),
                        (_, None) => "no PR".into(),
                    };
                    return mk(Verdict::Keep, why, pr);
                }
            },
        };
        if let Some(n) = w.detached_commits.filter(|n| *n > 0) {
            return mk(
                Verdict::Review,
                format!(
                    "{proven}, but {n} commit{} on no branch",
                    if n == 1 { "" } else { "s" }
                ),
                pr,
            );
        }
        if w.locked {
            let why = w
                .lock_reason
                .as_deref()
                .map(|r| format!(" ({r})"))
                .unwrap_or_default();
            return mk(Verdict::Review, format!("{proven}, but locked{why}"), pr);
        }
        match w.dirty {
            Some(true) => {
                let absorbed = crate::absorbed::snapshot(&w.path)
                    .ok()
                    .flatten()
                    .and_then(|c| crate::absorbed::judge(&self.root, base, &c).ok())
                    .is_some_and(|a| matches!(a.grade, Grade::Exact | Grade::Empty));
                let why = if absorbed {
                    format!("{proven}; its uncommitted changes are already in {base}")
                } else {
                    format!("{proven}, but has uncommitted changes")
                };
                mk(Verdict::Review, why, pr)
            }
            None => mk(
                Verdict::Review,
                format!("{proven}, but couldn't check for changes"),
                pr,
            ),
            Some(false) => mk(Verdict::Prune, proven, pr),
        }
    }

    fn classify(&self, i: &CloneInfo, pr: Option<Pr>, min_age_secs: u64, min_age_source: &str) -> MergeCheck {
        let base = &self.config.base;
        let root = &self.root;
        let mk = |verdict, reason: String, pr: Option<Pr>| MergeCheck {
            clone: i.name.clone(),
            branch: i.branch.clone(),
            head: i.head.clone(),
            pr,
            verdict,
            reason,
            held_until: None,
            own_bytes: i.own_bytes,
        };
        // Mid-rebase or merge, HEAD is a temporary commit: nothing to judge.
        if let Some(op) = i.operation {
            return mk(Verdict::Keep, format!("{} stopped on conflicts", op.word()), pr);
        }
        let Some(head) = i.head.clone() else {
            return mk(Verdict::Keep, "no commit".into(), pr);
        };
        let in_base = git::ok(root, &["merge-base", "--is-ancestor", &head, base]);
        let proven = match &pr {
            Some(p) if p.state == PrState::Merged => match merged_proof(root, base, &head, p) {
                Ok(r) => Some(r),
                Err(r) => return mk(Verdict::Review, r, pr),
            },
            Some(p) => return mk(Verdict::Keep, pr_word(p), pr),
            // No PR: a branch may be fresh work or a pulled base, which look the
            // same, so it stays. A detached checkout of base history holds nothing.
            None if in_base && i.branch.is_none() => Some(format!("detached, already in {base}")),
            None => return mk(Verdict::Keep, "no PR".into(), pr),
        };
        let reason = proven.unwrap_or_default();
        match i.dirty {
            Some(true) => mk(
                Verdict::Review,
                format!("{reason}, but has uncommitted changes"),
                pr,
            ),
            None => mk(
                Verdict::Review,
                format!("{reason}, but couldn't mount it to check for changes"),
                pr,
            ),
            Some(false) if too_young(i.created_at, min_age_secs, now_unix()) => MergeCheck {
                held_until: Some(i.created_at + min_age_secs),
                ..mk(
                    Verdict::Keep,
                    format!(
                        "{reason}, but kept until it is {} old ({min_age_source})",
                        crate::schedule::span(min_age_secs)
                    ),
                    pr,
                )
            },
            Some(false) => mk(Verdict::Prune, reason, pr),
        }
    }
}

/// Whether a clone created at `created_at` is younger than `min_age_secs` at
/// `now`. No minimum, or a creation time clove never recorded (0), never
/// holds a clone back.
fn too_young(created_at: u64, min_age_secs: u64, now: u64) -> bool {
    min_age_secs > 0 && created_at > 0 && now.saturating_sub(created_at) < min_age_secs
}

/// Clones looked at side by side once GitHub has answered: enough to hide
/// git's latency, few enough not to fight over the disk.
const LOCAL_CHECKS: usize = 4;

/// Auto-prune leaves a clone alone until git has been quiet in it this long.
pub const AUTO_IDLE_SECS: u64 = 3600;

/// Options for removing what a check proved merged.
pub fn prune_options(by: By, reason: &str) -> crate::ops::RemoveOptions {
    crate::ops::RemoveOptions {
        force: false,
        delete_branch: true,
        branch_merged: true,
        unlock: false,
        by,
        reason: Some(reason.to_string()),
        teardown: Default::default(),
        purge: false,
        force_unmount: false,
    }
}

/// Key for a plain worktree among the clone names in a PR lookup.
fn wt_key(path: &Path) -> String {
    format!("worktree:{}", path.display())
}

fn pr_word(p: &Pr) -> String {
    let s = if p.state == PrState::Open {
        "open"
    } else {
        "closed, not merged"
    };
    format!("PR #{} {s}", p.number)
}

/// Whether merged PR `p` covers `head`: Ok with the proof, or Err saying
/// what came after it.
fn merged_proof(root: &Path, base: &str, head: &str, p: &Pr) -> Result<String, String> {
    ensure_object(root, base, &p.head_oid, p.number);
    let in_base = git::ok(root, &["merge-base", "--is-ancestor", head, base]);
    if p.head_oid.starts_with(head) || head.starts_with(&p.head_oid) {
        Ok(format!("PR #{} merged", p.number))
    } else if git::ok(root, &["merge-base", "--is-ancestor", head, &p.head_oid]) {
        Ok(format!("PR #{} merged (contains this tip)", p.number))
    } else if in_base || crate::absorbed::merge_is_noop(root, base, head) {
        Ok(format!("PR #{} merged, nothing left that {base} lacks", p.number))
    } else {
        let extra = git::count_commits(root, &format!("{}..{head}", p.head_oid)).unwrap_or(0);
        Err(format!(
            "PR #{} merged, but {extra} commit{} after it",
            p.number,
            if extra == 1 { "" } else { "s" }
        ))
    }
}

/// The PR head may never have been fetched (someone else pushed it, or the
/// branch was deleted). The forge keeps it under its PR ref.
fn ensure_object(root: &Path, base: &str, oid: &str, number: u32) {
    if git::ok(root, &["cat-file", "-e", &format!("{oid}^{{commit}}")]) {
        return;
    }
    let _ = git::run_ok(
        root,
        &[
            "fetch",
            "--quiet",
            &crate::forge::pr_remote(root, base),
            &crate::forge::pr_ref(root, base, number),
        ],
    );
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn min_age_holds_only_young_clones() {
        let now = 1_000_000;
        assert!(too_young(now - 3600, 24 * 3600, now));
        assert!(!too_young(now - 24 * 3600, 24 * 3600, now));
        assert!(!too_young(now - 3600, 0, now));
        assert!(!too_young(0, 24 * 3600, now));
    }

    #[test]
    fn progress_reads_as_a_line() {
        assert_eq!(
            CheckProgress::GitHub { branches: 1 }.describe(),
            "asking GitHub about 1 branch"
        );
        assert_eq!(
            CheckProgress::Local { done: 5, total: 9 }.describe(),
            "checking 9 merged clones for changes, 5 of 9"
        );
    }
}
