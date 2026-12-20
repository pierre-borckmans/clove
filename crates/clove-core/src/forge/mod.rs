//! The code host behind the base's remote, where PRs live. GitHub is the
//! only one so far.

mod github;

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
}

/// The forge of the base's remote, or why there is none.
pub fn detect(root: &Path, base: &str) -> Result<Box<dyn Forge>, String> {
    Ok(Box::new(github::GitHub::detect(root, base)?))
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
    /// (owner, repo) when given as a URL, to check against origin.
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

/// Refuses a PR URL from another repository than `remote`'s: its head would
/// not be there to fetch.
pub fn check_pr_repo(root: &Path, remote: &str, spec: &PrSpec) -> Result<()> {
    let Some((owner, repo)) = &spec.repo else {
        return Ok(());
    };
    match github::remote_repo(root, remote) {
        Some((o, r)) if o.eq_ignore_ascii_case(owner) && r.eq_ignore_ascii_case(repo) => Ok(()),
        Some((o, r)) => bail!(
            "pull request {} is on {owner}/{repo}, but {remote} is {o}/{r}; clone that repository, or use pr:{} for {o}/{r}'s PR",
            spec.number,
            spec.number
        ),
        None => bail!("{remote} is not on GitHub, so it has no pull request from {owner}/{repo}"),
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
    fn a_url_must_name_the_remote_repository() {
        let dir = tempfile::tempdir().unwrap();
        let root = dir.path();
        crate::git::run_ok(root, &["init", "-q"]).unwrap();
        crate::git::run_ok(root, &["remote", "add", "origin", "git@github.com:Acme/mono.git"]).unwrap();
        let ok = spec("https://github.com/acme/Mono/pull/3").unwrap();
        check_pr_repo(root, "origin", &ok).unwrap();
        let other = spec("https://github.com/someone/else/pull/3").unwrap();
        let e = check_pr_repo(root, "origin", &other).unwrap_err().to_string();
        assert!(e.contains("someone/else") && e.contains("Acme/mono"), "{e}");
        check_pr_repo(root, "origin", &spec("pr:3").unwrap()).unwrap();
    }
}
