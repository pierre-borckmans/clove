//! The code host behind the base's remote, where PRs live. GitHub is the
//! only one so far.

mod github;

use crate::git;
use crate::prune::Pr;
use anyhow::{Result, bail};
use std::collections::BTreeMap;
use std::path::Path;

pub trait Forge {
    /// "GitHub", for messages.
    fn name(&self) -> &'static str;
    /// PRs for (id, branch) pairs, by id: the newest same-repo PR whose head
    /// is the branch, or PR N itself for a `pr/N` branch, with its attention.
    fn lookup_prs(&self, asks: &[(String, String)]) -> Result<BTreeMap<String, Pr>>;
    /// Closes PR `number`, with `comment` posted on it if given.
    fn close_pr(&self, number: u32, comment: Option<&str>) -> Result<()>;
    /// The ref on the remote that holds PR `number`'s head.
    fn pr_ref(&self, number: u32) -> String;
    /// Where PR `number`'s head branch lives, and whether you may push to it.
    fn pr_head(&self, number: u32) -> Result<PrHead>;
}

/// The branch a pull request was opened from.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct PrHead {
    /// The branch is on the repository the PR targets, not on a fork.
    pub same_repo: bool,
    pub branch: String,
    /// `owner/repo` holding the branch; None once that fork is deleted.
    pub repo: Option<String>,
    /// Its URL, in the style (ssh or https) of the PR's remote.
    pub url: Option<String>,
    /// The author allows edits by maintainers.
    pub maintainer_can_modify: bool,
    /// You can push to the repository the PR targets.
    pub viewer_can_push: bool,
}

/// The forge of the base's remote, or why there is none.
pub fn detect(root: &Path, base: &str) -> Result<Box<dyn Forge>, String> {
    for_remote(root, &pr_remote(root, base))
}

/// The forge of `remote`, or why there is none.
pub fn for_remote(root: &Path, remote: &str) -> Result<Box<dyn Forge>, String> {
    Ok(Box::new(github::GitHub::for_remote(root, remote)?))
}

/// The remote PRs live on: the base's (`upstream` for `upstream/main`), or
/// origin when the base is a local branch.
pub fn pr_remote(root: &Path, base: &str) -> String {
    git::split_remote_ref(root, base)
        .map(|(r, _)| r)
        .unwrap_or_else(|| "origin".into())
}

/// [`Forge::pr_ref`] on the base's remote. A remote no forge claims (a plain
/// git server, a test's local repo) gets GitHub's layout.
pub fn pr_ref(root: &Path, base: &str, number: u32) -> String {
    detect(root, base).map_or_else(|_| github::pr_ref(number), |f| f.pr_ref(number))
}

/// A pull request named in `clove new`'s branch argument.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct PrSpec {
    pub number: u32,
    /// (owner, repo) when given as a URL, to find its remote by.
    pub repo: Option<(String, String)>,
}

/// `pr:123`, `pr:#123` or `https://github.com/owner/repo/pull/123` as a
/// [`PrSpec`]; `None` for an ordinary branch name. Branch names can't hold
/// `:`, so a malformed one of these is an error, not a branch.
pub fn parse_pr_spec(arg: &str) -> Result<Option<PrSpec>> {
    let arg = arg.trim();
    if let Some(n) = arg.strip_prefix("pr:") {
        let Some(number) = pr_number(n.trim_start_matches('#')) else {
            bail!("expected pr:<number>, got {arg}");
        };
        return Ok(Some(PrSpec { number, repo: None }));
    }
    let Some(rest) = arg
        .strip_prefix("https://")
        .or_else(|| arg.strip_prefix("http://"))
    else {
        return Ok(None);
    };
    let path = rest.split(['?', '#']).next().unwrap_or_default();
    let parts: Vec<&str> = path.split('/').collect();
    match parts[..] {
        [host, owner, repo, "pull", n, ..]
            if host.eq_ignore_ascii_case("github.com") || host.eq_ignore_ascii_case("www.github.com") =>
        {
            let Some(number) = pr_number(n) else {
                bail!("expected a pull request number in {arg}");
            };
            Ok(Some(PrSpec {
                number,
                repo: Some((owner.to_string(), repo.to_string())),
            }))
        }
        _ => bail!(
            "{arg} is not a GitHub pull request URL (expected https://github.com/<owner>/<repo>/pull/<number>)"
        ),
    }
}

fn pr_number(n: &str) -> Option<u32> {
    n.parse::<u32>()
        .ok()
        .filter(|_| !n.is_empty() && n.chars().all(|c| c.is_ascii_digit()))
}

/// The remote to fetch `spec` from: the base's for `pr:N`, the one on the
/// URL's repository for a link (the base's first if both match).
pub fn remote_for_pr(root: &Path, base: &str, spec: &PrSpec) -> Result<String> {
    let first = pr_remote(root, base);
    let Some((owner, repo)) = &spec.repo else {
        return Ok(first);
    };
    let listed = git::out(root, &["remote"]).unwrap_or_default();
    let mut remotes = vec![first.clone()];
    remotes.extend(listed.lines().map(str::to_string).filter(|r| *r != first));
    let mut seen = vec![];
    for r in remotes {
        match github::remote_repo(root, &r) {
            Some((o, n)) if o.eq_ignore_ascii_case(owner) && n.eq_ignore_ascii_case(repo) => return Ok(r),
            Some((o, n)) => seen.push(format!("{r} is {o}/{n}")),
            None => {}
        }
    }
    if seen.is_empty() {
        bail!(
            "no remote here is on GitHub, so none has pull request {} from {owner}/{repo}",
            spec.number
        );
    }
    bail!(
        "pull request {} is on {owner}/{repo}, but no remote here points there ({}); use pr:{} for {first}'s PR",
        spec.number,
        seen.join(", "),
        spec.number
    )
}

/// How [`PrTracking::note`] starts.
const PR_NOTE: &str = "git push from pr/";

/// Whether `e` says where `git push` goes in a new PR clone: worth showing
/// even next to JSON output.
pub fn is_pr_note(e: &crate::events::Event) -> bool {
    matches!(e, crate::events::Event::Info { message } if message.starts_with(PR_NOTE))
}

/// How the `pr/N` branch of a pull request fetched from `remote` tracks it.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct PrTracking {
    /// `branch.pr/N.remote`: a remote's name, or the fork's URL.
    pub remote: String,
    /// `branch.pr/N.merge`.
    pub merge: String,
    /// `git push` goes to `merge` on `remote` (push.default=upstream for
    /// this branch), since the local name differs from the PR's branch.
    pub push: bool,
    /// What to tell the user about pushing from the clone.
    pub note: Option<String>,
}

/// [`PrTracking`] for PR `number` on `remote`, asking its forge where the
/// head branch lives.
pub fn pr_tracking(root: &Path, base: &str, remote: &str, number: u32) -> PrTracking {
    let pr_ref = pr_ref(root, base, number);
    let head = for_remote(root, remote).and_then(|f| {
        f.pr_head(number)
            .map_err(|e| format!("clove couldn't ask the forge where its branch is ({e:#})"))
    });
    tracking(remote, &pr_ref, number, head)
}

fn tracking(remote: &str, pr_ref: &str, number: u32, head: Result<PrHead, String>) -> PrTracking {
    let read_only = |why: String| PrTracking {
        remote: remote.to_string(),
        merge: pr_ref.to_string(),
        push: false,
        note: Some(format!("{PR_NOTE}{number} won't reach the pull request: {why}")),
    };
    let h = match head {
        Ok(h) => h,
        Err(why) => return read_only(why),
    };
    if h.same_repo {
        return PrTracking {
            remote: remote.to_string(),
            merge: format!("refs/heads/{}", h.branch),
            push: true,
            note: None,
        };
    }
    let (Some(repo), Some(url)) = (h.repo, h.url) else {
        return read_only("its fork was deleted".into());
    };
    if !h.viewer_can_push {
        return read_only(format!("you can't push to {remote}'s repository"));
    }
    if !h.maintainer_can_modify {
        return read_only(format!("{repo}'s owner doesn't allow edits by maintainers"));
    }
    PrTracking {
        remote: url,
        merge: format!("refs/heads/{}", h.branch),
        push: true,
        note: Some(format!(
            "{PR_NOTE}{number} goes to {repo}'s branch {}, and git pull gets it (edits by maintainers are allowed)",
            h.branch
        )),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn spec(arg: &str) -> Option<PrSpec> {
        parse_pr_spec(arg).unwrap()
    }

    #[test]
    fn pr_forms_parse_to_a_number() {
        assert_eq!(
            spec("pr:123"),
            Some(PrSpec {
                number: 123,
                repo: None
            })
        );
        assert_eq!(
            spec("pr:#9"),
            Some(PrSpec {
                number: 9,
                repo: None
            })
        );
        let url = Some(PrSpec {
            number: 42,
            repo: Some(("acme".into(), "mono".into())),
        });
        assert_eq!(spec("https://github.com/acme/mono/pull/42"), url);
        assert_eq!(spec("https://github.com/acme/mono/pull/42/files"), url);
        assert_eq!(spec("https://github.com/acme/mono/pull/42#discussion_r1"), url);
        assert_eq!(spec("http://www.github.com/acme/mono/pull/42?w=1"), url);
        assert_eq!(spec("  https://github.com/acme/mono/pull/42\n"), url);
    }

    #[test]
    fn branch_names_are_not_prs() {
        assert_eq!(spec("feat/login"), None);
        assert_eq!(spec("pr/12"), None);
        assert_eq!(spec("pull/12"), None);
    }

    #[test]
    fn malformed_pr_forms_are_errors() {
        for bad in [
            "pr:",
            "pr:abc",
            "pr:+1",
            "https://github.com/acme/mono/pull/x",
            "https://github.com/acme/mono/issues/42",
            "https://gitlab.com/acme/mono/-/merge_requests/4",
        ] {
            assert!(parse_pr_spec(bad).is_err(), "{bad}");
        }
    }

    #[test]
    fn a_url_picks_the_remote_on_its_repository() {
        let dir = tempfile::tempdir().unwrap();
        let root = dir.path();
        let git = |args: &[&str]| crate::git::run_ok(root, args).unwrap();
        git(&["init", "-q"]);
        git(&["remote", "add", "origin", "git@github.com:me/mono.git"]);
        git(&["remote", "add", "upstream", "https://github.com/Acme/mono.git"]);
        let remote = |base: &str, arg: &str| remote_for_pr(root, base, &spec(arg).unwrap());
        assert_eq!(remote("origin/main", "pr:3").unwrap(), "origin");
        assert_eq!(remote("upstream/main", "pr:3").unwrap(), "upstream");
        assert_eq!(remote("main", "pr:3").unwrap(), "origin");
        assert_eq!(
            remote("origin/main", "https://github.com/acme/Mono/pull/3").unwrap(),
            "upstream"
        );
        assert_eq!(
            remote("upstream/main", "https://github.com/me/mono/pull/3").unwrap(),
            "origin"
        );
        let e = remote("upstream/main", "https://github.com/someone/else/pull/3")
            .unwrap_err()
            .to_string();
        assert!(
            e.contains("someone/else")
                && e.contains("upstream is Acme/mono")
                && e.contains("origin is me/mono"),
            "{e}"
        );
    }

    #[test]
    fn a_url_needs_a_github_remote() {
        let dir = tempfile::tempdir().unwrap();
        let root = dir.path();
        crate::git::run_ok(root, &["init", "-q"]).unwrap();
        crate::git::run_ok(root, &["remote", "add", "origin", "/srv/git/mono.git"]).unwrap();
        let e = remote_for_pr(
            root,
            "origin/main",
            &spec("https://github.com/a/b/pull/1").unwrap(),
        )
        .unwrap_err()
        .to_string();
        assert!(e.contains("no remote here is on GitHub"), "{e}");
    }

    fn head(same_repo: bool, can_modify: bool, can_push: bool) -> PrHead {
        PrHead {
            same_repo,
            branch: "fix".into(),
            repo: Some("contrib/mono".into()),
            url: Some("git@github.com:contrib/mono.git".into()),
            maintainer_can_modify: can_modify,
            viewer_can_push: can_push,
        }
    }

    #[test]
    fn a_pr_branch_pushes_where_github_lets_you() {
        let t = |h| tracking("upstream", "refs/pull/7/head", 7, h);
        let fork = t(Ok(head(false, true, true)));
        assert_eq!(
            (fork.remote.as_str(), fork.merge.as_str(), fork.push),
            ("git@github.com:contrib/mono.git", "refs/heads/fix", true)
        );
        assert!(fork.note.unwrap().contains("contrib/mono's branch fix"));
        let same = t(Ok(head(true, false, false)));
        assert_eq!(
            (same.remote.as_str(), same.merge.as_str(), same.push, same.note),
            ("upstream", "refs/heads/fix", true, None)
        );
        for (h, why) in [
            (Ok(head(false, false, true)), "doesn't allow edits by maintainers"),
            (
                Ok(head(false, true, false)),
                "you can't push to upstream's repository",
            ),
            (
                Ok(PrHead {
                    repo: None,
                    url: None,
                    ..head(false, true, true)
                }),
                "fork was deleted",
            ),
            (Err("`gh` (GitHub's CLI) is not installed".to_string()), "`gh`"),
        ] {
            let r = t(h);
            assert_eq!(
                (r.remote.as_str(), r.merge.as_str(), r.push),
                ("upstream", "refs/pull/7/head", false)
            );
            assert!(r.note.as_deref().unwrap().contains(why), "{:?}", r.note);
        }
    }
}
