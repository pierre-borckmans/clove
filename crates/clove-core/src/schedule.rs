//! Every time-based thing clove does on its own, as rows a view can draw:
//! what runs, the rule that times it, the setting that changes it, and when
//! it last happened and happens next, read from the state files those runs
//! leave behind. Read-only: building a schedule runs nothing and asks no one.

use crate::prune::{AUTO_IDLE_SECS, PR_TICK_SECS, Verdict};
use crate::repo::Clove;
use crate::util::now_unix;
use serde::Serialize;

/// Who a row is about.
#[derive(Debug, Clone, Copy, Serialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum Scope {
    /// The machine: the background service and the update check.
    Machine,
    /// One repo: its base, golden image, branches.
    Repo,
    /// One clone of a repo.
    Clone,
    /// One entry in a repo's trash.
    Trash,
}

/// How a row is timed.
#[derive(Debug, Clone, Copy, Serialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum Kind {
    /// Runs every `period_secs`.
    Every,
    /// Happens `period_secs` after `last` (a deadline, not a loop).
    After,
    /// Runs when something happens, like a login; no clock.
    OnEvent,
}

/// What decides a value: a setting you can change, a command's flag, or a
/// constant in clove's code.
#[derive(Debug, Clone, Copy, Serialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum ControlKind {
    /// A config key: `clove config set <key> <value>`, per repo.
    Setting,
    /// A flag of a command, for the whole machine.
    Command,
    /// Built into clove: nothing changes it.
    Fixed,
}

#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
pub struct Control {
    pub kind: ControlKind,
    /// The config key, the command, or what the constant is.
    pub name: String,
    /// Its value now: "5m", "on", "3".
    pub value: String,
}

fn setting(key: &str, value: impl Into<String>) -> Control {
    Control {
        kind: ControlKind::Setting,
        name: key.into(),
        value: value.into(),
    }
}

fn command(cmd: &str, value: impl Into<String>) -> Control {
    Control {
        kind: ControlKind::Command,
        name: cmd.into(),
        value: value.into(),
    }
}

fn fixed(what: &str, value: impl Into<String>) -> Control {
    Control {
        kind: ControlKind::Fixed,
        name: what.into(),
        value: value.into(),
    }
}

fn on(b: bool) -> String {
    if b { "on" } else { "off" }.into()
}

#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
pub struct Timer {
    /// Stable, for views and tests: "fetch", "auto-prune".
    pub id: String,
    pub scope: Scope,
    pub kind: Kind,
    pub name: String,
    /// What happens when it fires.
    pub does: String,
    /// The rule in words: "every 60s", "24h after it was built".
    pub rule: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub period_secs: Option<u64>,
    /// What decides its timing: settings, a command, or constants.
    #[serde(skip_serializing_if = "Vec::is_empty")]
    pub controls: Vec<Control>,
    /// When it last happened (unix seconds), as far as clove can tell.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub last: Option<u64>,
    /// When it happens next (unix seconds). In the past: due, waiting for
    /// whatever runs it (the service, the next clone).
    #[serde(skip_serializing_if = "Option::is_none")]
    pub next: Option<u64>,
    /// The clone or trash entry it is about.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub subject: Option<String>,
    /// Why it doesn't run now: "prune.auto is off", "service not installed".
    #[serde(skip_serializing_if = "Option::is_none")]
    pub off: Option<String>,
    /// More on its state: "6 commits behind origin/main (stale past 3)".
    #[serde(skip_serializing_if = "Option::is_none")]
    pub note: Option<String>,
}

impl Timer {
    fn new(id: &str, scope: Scope, kind: Kind, name: &str, does: &str, rule: String) -> Self {
        Timer {
            id: id.into(),
            scope,
            kind,
            name: name.into(),
            does: does.into(),
            rule,
            period_secs: None,
            controls: vec![],
            last: None,
            next: None,
            subject: None,
            off: None,
            note: None,
        }
    }

    fn period(mut self, secs: u64) -> Self {
        self.period_secs = Some(secs);
        self
    }

    fn controls(mut self, c: Vec<Control>) -> Self {
        self.controls = c;
        self
    }

    /// Last at `last`, next one period later.
    fn from(mut self, last: Option<u64>) -> Self {
        self.last = last;
        self.next = match (last, self.period_secs) {
            (Some(l), Some(p)) => Some(l + p),
            _ => None,
        };
        self
    }

    fn off(mut self, why: Option<String>) -> Self {
        self.off = why;
        self
    }

    fn note(mut self, n: Option<String>) -> Self {
        self.note = n;
        self
    }

    fn subject(mut self, s: &str) -> Self {
        self.subject = Some(s.into());
        self
    }
}

/// One step of a flow: what happens, how long it waits first, and what
/// decides it.
#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
pub struct Step {
    pub text: String,
    /// The wait or interval before it, in words: "every 1m", "after 1h quiet".
    #[serde(skip_serializing_if = "Option::is_none")]
    pub wait: Option<String>,
    #[serde(skip_serializing_if = "Vec::is_empty")]
    pub controls: Vec<Control>,
}

/// How several timers chain into one outcome, with this repo's values:
/// "PR watcher, every 1m → merged and clean → quiet for 1h → trash → 1d → gone".
#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
pub struct Flow {
    pub id: String,
    pub title: String,
    /// The outcome, in one line.
    pub summary: String,
    pub steps: Vec<Step>,
    /// Why it doesn't run now, as for a timer.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub off: Option<String>,
}

fn step(text: impl Into<String>, wait: Option<String>, controls: Vec<Control>) -> Step {
    Step {
        text: text.into(),
        wait,
        controls,
    }
}

/// `trash.min_free` as set, or its default.
fn min_free(c: &Clove) -> String {
    c.config
        .trash
        .min_free
        .map(|m| m.show())
        .unwrap_or_else(|| "10%, up to 50G".into())
}

#[derive(Debug, Clone, Serialize)]
pub struct RepoSchedule {
    pub repo: String,
    pub root: std::path::PathBuf,
    pub flows: Vec<Flow>,
    pub timers: Vec<Timer>,
}

/// Every control a repo's flows and timers name, once each: settings first,
/// then commands, then what is built in.
pub fn controls(machine: &[Timer], repo: &RepoSchedule) -> Vec<Control> {
    let mut out: Vec<Control> = vec![];
    let all = repo
        .flows
        .iter()
        .flat_map(|f| f.steps.iter().flat_map(|s| s.controls.iter()))
        .chain(machine.iter().chain(&repo.timers).flat_map(|t| t.controls.iter()));
    for c in all {
        if !out.iter().any(|o| o.name == c.name) {
            out.push(c.clone());
        }
    }
    out.sort_by_key(|c| c.kind as u8);
    out
}

#[derive(Debug, Clone, Serialize)]
pub struct Schedule {
    /// When it was read (unix seconds): `last` and `next` are relative to it.
    pub now: u64,
    pub machine: Vec<Timer>,
    pub repos: Vec<RepoSchedule>,
}

/// Seconds as clove's settings write them: "60s", "5m", "4h", "1d".
pub fn span(secs: u64) -> String {
    match secs {
        s if s >= 86_400 && s % 86_400 == 0 => format!("{}d", s / 86_400),
        s if s >= 3600 && s % 3600 == 0 => format!("{}h", s / 3600),
        s if s >= 60 && s % 60 == 0 => format!("{}m", s / 60),
        s => format!("{s}s"),
    }
}

fn mtime(p: &std::path::Path) -> Option<u64> {
    std::fs::metadata(p)
        .and_then(|m| m.modified())
        .ok()?
        .duration_since(std::time::UNIX_EPOCH)
        .ok()
        .map(|d| d.as_secs())
}

/// The machine's rows, then each repo's.
pub fn schedule(repos: &[Clove]) -> Schedule {
    Schedule {
        now: now_unix(),
        machine: machine(repos),
        repos: repos
            .iter()
            .map(|c| RepoSchedule {
                repo: c.name.clone(),
                root: c.root.clone(),
                flows: c.flows(),
                timers: c.timers(),
            })
            .collect(),
    }
}

/// The background service and the update check, shared by every repo.
pub fn machine(repos: &[Clove]) -> Vec<Timer> {
    let installed = crate::service::status();
    let has = |label: &str| installed.iter().any(|(l, on)| l.contains(label) && *on);
    let not_installed = |label: &str| {
        (crate::service::disabled() || !has(label))
            .then(|| "the background service isn't installed (`clove service install`)".to_string())
    };
    let logs = crate::state_home().join("logs");
    let every = crate::service::refresh_every().unwrap_or(crate::service::DEFAULT_EVERY);
    let prs_last = repos
        .iter()
        .filter_map(|c| c.pr_watch().map(|w| w.ticked_at))
        .max();
    let update = crate::upgrade::load_cache(&crate::upgrade::cache_path());
    vec![
        Timer::new(
            "service-mount",
            Scope::Machine,
            Kind::OnEvent,
            "Mount at login",
            "mounts every clone again after a restart, except those idle past mount.idle_after",
            "at login".into(),
        )
        .off(not_installed("mount"))
        .note(mtime(&logs.join("dev.clove.mount.log")).map(|_| "logs to ~/.clove/logs/dev.clove.mount.log".into())),
        Timer::new(
            "service-refresh",
            Scope::Machine,
            Kind::Every,
            "Refresh agent",
            "fetches each repo's base when due, re-judges branches, rebuilds a stale golden image, refills the spare clone",
            format!("when a fetch writes a repo's FETCH_HEAD, and every {}", span(every)),
        )
        .period(every)
        .controls(vec![command("clove service install --every", span(every))])
        .from(mtime(&logs.join("dev.clove.refresh.log")))
        .off(not_installed("refresh")),
        Timer::new(
            "service-prs",
            Scope::Machine,
            Kind::Every,
            "PR watcher",
            "asks GitHub about every clone's PR, empties expired trash, auto-prunes merged clones, unmounts idle ones",
            format!("every {}", span(PR_TICK_SECS)),
        )
        .period(PR_TICK_SECS)
        .controls(vec![fixed("PR watcher interval", span(PR_TICK_SECS))])
        .from(prs_last)
        .off(not_installed("prs")),
        Timer::new(
            "update-check",
            Scope::Machine,
            Kind::Every,
            "Update check",
            "looks for a new clove release (the CLI, the terminal UI and the app share one answer)",
            format!("every {}, while one of them runs", span(crate::upgrade::CHECK_EVERY)),
        )
        .period(crate::upgrade::CHECK_EVERY)
        .controls(vec![fixed("update check interval", span(crate::upgrade::CHECK_EVERY))])
        .from((update.checked_at > 0).then_some(update.checked_at)),
    ]
}

impl Clove {
    /// How this repo's timers chain, with its config's values.
    pub fn flows(&self) -> Vec<Flow> {
        let base = &self.config.base;
        let fetch = span(self.config.fetch_interval);
        let every = crate::service::refresh_every().map(span);
        let agent = match &every {
            Some(e) => format!("when a fetch writes FETCH_HEAD, and every {e}"),
            None => "only when the service is installed".into(),
        };
        let r = &self.config.refresh;
        let service_off = crate::service::refresh_every()
            .is_none()
            .then(|| "the background service isn't installed (`clove service install`)".to_string());
        let mut out = vec![
            Flow {
                id: "new-clone".into(),
                title: "Making a clone".into(),
                summary: format!("`clove new` starts from the golden image, on an up-to-date {base}"),
                steps: vec![
                    step(
                        format!("fetch {base}, unless the last fetch is more recent than {fetch}"),
                        None,
                        vec![
                            setting("fetch_interval", fetch.clone()),
                            setting("fetch", on(self.config.fetch)),
                        ],
                    ),
                    step(
                        "copy the golden image: about a second, whatever the repo's size",
                        None,
                        vec![],
                    ),
                    step(
                        "rerun only the setup steps whose watched files changed since the image was built",
                        None,
                        vec![setting("[[add_step]] watch", "")],
                    ),
                ],
                off: None,
            },
            Flow {
                id: "golden-refresh".into(),
                title: "Keeping the golden image fresh".into(),
                summary: "the refresh agent rebuilds a stale image in the background, so clones rerun less"
                    .into(),
                steps: vec![
                    step(
                        "the refresh agent wakes",
                        Some(agent),
                        vec![command(
                            "clove service install --every",
                            every.clone().unwrap_or_else(|| "not installed".into()),
                        )],
                    ),
                    step(
                        format!("it fetches {base} if the last fetch is older than {fetch}"),
                        None,
                        vec![setting("fetch_interval", fetch.clone())],
                    ),
                    step(
                        format!(
                            "the image is stale once it is {} old, {} commits behind {base}, or a step's watched files changed",
                            span(r.max_age_secs),
                            r.max_behind
                        ),
                        None,
                        vec![
                            setting("refresh.max_age", span(r.max_age_secs)),
                            setting("refresh.max_behind", r.max_behind.to_string()),
                        ],
                    ),
                    step(
                        "it rebuilds the image, rerunning only the steps whose inputs changed, then refills the spare clone",
                        None,
                        vec![setting("refresh.auto", on(r.auto))],
                    ),
                ],
                off: service_off
                    .clone()
                    .or_else(|| (!r.auto).then(|| "refresh.auto is off".into())),
            },
        ];
        let keep = span(self.config.trash.keep_secs);
        let min_age = span(self.config.prune.min_age_secs);
        out.push(Flow {
            id: "merged-clone".into(),
            title: "After a PR merges".into(),
            summary: "a merged, clean clone goes to the trash on its own, then for good".into(),
            steps: vec![
                step(
                    "the PR watcher asks GitHub about every clone's PR",
                    Some(format!("every {}", span(PR_TICK_SECS))),
                    vec![fixed("PR watcher interval", span(PR_TICK_SECS))],
                ),
                step(
                    "a clone counts as done when its PR merged, its tip is what merged, and it has no uncommitted changes",
                    None,
                    vec![],
                ),
                step(
                    "it waits until git has been quiet in the clone: creating it, a commit, a checkout or staging restart the clock",
                    Some(format!("{} quiet", span(AUTO_IDLE_SECS))),
                    vec![
                        setting("prune.auto", on(self.config.prune.auto)),
                        fixed("auto-prune quiet time", span(AUTO_IDLE_SECS)),
                    ],
                ),
                step(
                    "it keeps a merged clone until it is prune.min_age old, measured from when it was created; 0 prunes at any age",
                    Some(format!("min age {min_age}")),
                    vec![setting("prune.min_age", min_age.clone())],
                ),
                step(
                    "it moves the clone to the trash; `clove restore` brings it back",
                    None,
                    vec![],
                ),
                step(
                    "the service deletes it for good, sooner if the disk runs low",
                    Some(format!("{keep} later")),
                    vec![
                        setting("trash.keep", keep.clone()),
                        setting("trash.min_free", min_free(self)),
                    ],
                ),
            ],
            off: service_off
                .clone()
                .or_else(|| (!self.config.prune.auto).then(|| "prune.auto is off: `clove prune` removes merged clones when you run it".into())),
        });
        let idle = self.config.mount.idle_after_secs;
        let idle_span = if idle == 0 { "0".to_string() } else { span(idle) };
        out.push(Flow {
            id: "idle-unmount".into(),
            title: "Unmounting idle clones".into(),
            summary: "clones nobody uses are unmounted, so few disk images stay attached; using one mounts it again"
                .into(),
            steps: vec![
                step(
                    "the PR watcher looks at every mounted clone",
                    Some(format!("every {}", span(PR_TICK_SECS))),
                    vec![fixed("PR watcher interval", span(PR_TICK_SECS))],
                ),
                step(
                    "a clone is idle when nothing runs in it and neither git nor a write to its files happened for mount.idle_after",
                    (idle > 0).then(|| format!("{} quiet", span(idle))),
                    vec![setting("mount.idle_after", idle_span.clone())],
                ),
                step(
                    "it unmounts it, files kept; clove log lists it",
                    None,
                    vec![],
                ),
                step(
                    "at login the service mounts every clone but the idle ones",
                    Some("at login".into()),
                    vec![],
                ),
                step(
                    "clove path, cd, run or opening it in the app mounts it again",
                    None,
                    vec![],
                ),
            ],
            off: if cfg!(target_os = "linux") {
                Some("clones share one volume on Linux".into())
            } else {
                service_off
                    .clone()
                    .or_else(|| (idle == 0).then(|| "mount.idle_after is 0: clones stay mounted".into()))
            },
        });
        out.push(Flow {
            id: "branches".into(),
            title: "Old branches".into(),
            summary: format!("branches outside clones whose change {base} already has show up in cleanup"),
            steps: vec![
                step(
                    "the refresh agent judges each local branch no worktree has checked out",
                    Some("on each run".into()),
                    vec![],
                ),
                step(
                    format!(
                        "a verdict is kept while the branch doesn't move; one with work the base lacks is judged again at most every {}",
                        span(crate::branches::BACKGROUND_PARTIAL_SECS)
                    ),
                    None,
                    vec![fixed("partial branch recheck", span(crate::branches::BACKGROUND_PARTIAL_SECS))],
                ),
                step(
                    "cleanup lists the exact, likely and empty ones; nothing is deleted until you pick",
                    None,
                    vec![],
                ),
            ],
            off: service_off,
        });
        out
    }

    /// This repo's rows: its base, golden image and branches, then its clones
    /// waiting on auto-prune, then its trash.
    pub fn timers(&self) -> Vec<Timer> {
        let now = now_unix();
        let base = &self.config.base;
        let mut out = vec![];

        let fetch = Timer::new(
            "fetch",
            Scope::Repo,
            Kind::After,
            "Fetch the base",
            &format!("`git fetch` of {base}, by `clove new` or the refresh agent"),
            format!(
                "at most every {}: one made sooner is skipped",
                span(self.config.fetch_interval)
            ),
        )
        .period(self.config.fetch_interval)
        .controls(vec![
            setting("fetch_interval", span(self.config.fetch_interval)),
            setting("fetch", on(self.config.fetch)),
        ])
        .from(mtime(&self.common_dir.join("FETCH_HEAD")))
        .off((!self.config.fetch).then(|| "fetch is off".into()));
        out.push(fetch);

        if let Ok(Some(meta)) = self.golden_meta() {
            let policy = &self.config.refresh;
            let fresh = self.freshness().ok().flatten();
            let note = fresh.as_ref().map(|f| {
                let behind = f.behind.unwrap_or(0);
                let mut s = format!(
                    "gen {} · {behind} commit{} behind {base} (stale past {})",
                    meta.generation,
                    if behind == 1 { "" } else { "s" },
                    policy.max_behind
                );
                match (&f.reason, f.refreshing) {
                    (_, Some(_)) => s.push_str(" · refreshing now"),
                    (Some(r), None) => s.push_str(&format!(" · stale: {r}")),
                    (None, None) => {}
                }
                s
            });
            let stale_now = fresh.as_ref().is_some_and(|f| f.stale);
            let mut t = Timer::new(
                "golden-age",
                Scope::Repo,
                Kind::After,
                "Golden image",
                "goes stale, and the refresh agent rebuilds it; commits on the base and changed step inputs make it stale sooner",
                format!("stale {} after it was built", span(policy.max_age_secs)),
            )
            .period(policy.max_age_secs)
            .controls(vec![
                setting("refresh.max_age", span(policy.max_age_secs)),
                setting("refresh.max_behind", policy.max_behind.to_string()),
                setting("refresh.auto", on(policy.auto)),
            ])
            .from(Some(meta.created_at))
            .note(note)
            .off((!policy.auto).then(|| "refresh.auto is off: `clove refresh` rebuilds it".into()));
            if stale_now {
                t.next = Some(now);
            }
            out.push(t);
        }

        if let Some((checked, _)) = self.branch_checks_cached() {
            out.push(
                Timer::new(
                    "branch-checks",
                    Scope::Repo,
                    Kind::Every,
                    "Branch check",
                    "judges local branches outside worktrees against the base, for cleanup",
                    format!(
                        "on each refresh agent run; a branch with work the base lacks at most every {}",
                        span(crate::branches::BACKGROUND_PARTIAL_SECS)
                    ),
                )
                .controls(vec![fixed(
                    "partial branch recheck",
                    span(crate::branches::BACKGROUND_PARTIAL_SECS),
                )])
                .from(Some(checked)),
            );
        }

        let watch = self.pr_watch();
        let auto = self.config.prune.auto;
        if let Some(cache) = self.prune_cache() {
            let names = self.clone_names().unwrap_or_default();
            for m in cache
                .checks
                .iter()
                .filter(|m| m.verdict == Verdict::Prune && names.contains(&m.clone))
            {
                let quiet = self.last_activity(&m.clone);
                let pr = m.pr.as_ref().map(|p| format!("PR #{} merged", p.number));
                out.push(
                    Timer::new(
                        "auto-prune",
                        Scope::Clone,
                        Kind::After,
                        "Auto-prune",
                        "removes the merged clone to the trash, on the PR watcher's next tick after this",
                        format!("{} after the last git activity in it", span(AUTO_IDLE_SECS)),
                    )
                    .period(AUTO_IDLE_SECS)
                    .controls(vec![
                        setting("prune.auto", on(auto)),
                        fixed("auto-prune quiet time", span(AUTO_IDLE_SECS)),
                    ])
                    .from(Some(quiet))
                    .subject(&m.clone)
                    .note(pr)
                    .off((!auto).then(|| "prune.auto is off: `clove prune` removes it".into())),
                );
            }
        }
        if watch.is_none() && auto {
            out.push(
                Timer::new(
                    "auto-prune",
                    Scope::Repo,
                    Kind::After,
                    "Auto-prune",
                    "removes merged clones",
                    format!(
                        "{} after the last git activity in a merged clone",
                        span(AUTO_IDLE_SECS)
                    ),
                )
                .off(Some("the PR watcher hasn't run for this repo yet".into())),
            );
        }

        let keep = self.config.trash.keep_secs;
        let mut trash = self.trash();
        trash.sort_by_key(|i| i.expires_at);
        for item in trash {
            out.push(
                Timer::new(
                    "trash-expiry",
                    Scope::Trash,
                    Kind::After,
                    "Trash",
                    "deletes the entry for good (sooner when the disk runs low, past trash.min_free)",
                    format!("{} after it was removed", span(keep)),
                )
                .period(keep)
                .controls(vec![
                    setting("trash.keep", span(keep)),
                    setting("trash.min_free", min_free(self)),
                ])
                .from(Some(item.entry.at))
                .subject(&item.entry.name),
            );
        }
        out
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn spans_read_like_settings() {
        assert_eq!(span(60), "1m");
        assert_eq!(span(300), "5m");
        assert_eq!(span(3600), "1h");
        assert_eq!(span(14_400), "4h");
        assert_eq!(span(86_400), "1d");
        assert_eq!(span(90), "90s");
    }

    #[test]
    fn a_period_puts_next_one_period_after_last() {
        let t = Timer::new("x", Scope::Repo, Kind::Every, "x", "x", "x".into())
            .period(300)
            .from(Some(1000));
        assert_eq!((t.last, t.next), (Some(1000), Some(1300)));
        let t = Timer::new("x", Scope::Repo, Kind::OnEvent, "x", "x", "x".into()).from(Some(1000));
        assert_eq!(t.next, None);
    }
}
