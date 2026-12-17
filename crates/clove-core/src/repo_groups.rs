//! Repo groups: named sections of the repo list, kept in
//! `<state home>/repo-groups.json` as repo roots, so the CLI, the TUI and the
//! app agree. A repo is in one group at most; a group exists while one of its
//! repos does. Ungrouped repos come first, then each group in its order;
//! within a section, repos keep the order of [`crate::repo_order`].

use crate::repo::{RepoRecord, known_repos_in, read_json, state_home, write_json};
use crate::repo_order;
use anyhow::{Result, bail};
use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};

const FILE: &str = "repo-groups.json";

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct RepoGroup {
    pub name: String,
    pub repos: Vec<PathBuf>,
}

pub(crate) fn saved(home: &Path) -> Vec<RepoGroup> {
    read_json(&home.join(FILE)).ok().flatten().unwrap_or_default()
}

/// The group `root` is in, as an index into `groups`.
fn index_of(groups: &[RepoGroup], root: &Path) -> Option<usize> {
    groups.iter().position(|g| g.repos.iter().any(|r| r == root))
}

/// `items` (already in the user's order) with ungrouped ones first, then
/// each group's in group order. Stable within a section.
pub(crate) fn arrange<T>(mut items: Vec<T>, groups: &[RepoGroup], root: impl Fn(&T) -> &Path) -> Vec<T> {
    items.sort_by_key(|t| index_of(groups, root(t)).map_or(0, |i| i + 1));
    items
}

/// A repo's group name.
pub fn group_of(root: &Path) -> Option<String> {
    let groups = saved(&state_home());
    index_of(&groups, root).map(|i| groups[i].name.clone())
}

/// The groups in order, each with its repos in list order. Repos clove no
/// longer manages and groups left empty are dropped.
pub fn list() -> Vec<RepoGroup> {
    list_in(&state_home())
}

pub(crate) fn list_in(home: &Path) -> Vec<RepoGroup> {
    let known = known_repos_in(home);
    saved(home)
        .into_iter()
        .map(|g| RepoGroup {
            repos: known
                .iter()
                .filter(|r| g.repos.contains(&r.root))
                .map(|r| r.root.clone())
                .collect(),
            name: g.name,
        })
        .filter(|g| !g.repos.is_empty())
        .collect()
}

/// A group name: trimmed, 1 to 40 characters, no slashes or control characters.
pub fn check_name(name: &str) -> Result<String> {
    crate::groups::check_name(name)
}

/// The whole list at once, as the app sends it after a drag: `ungrouped`
/// first, then each group with its repos, in order. Roots clove doesn't
/// manage are skipped; repos left out keep their place after the ones named.
pub fn set_layout(ungrouped: &[PathBuf], groups: &[RepoGroup]) -> Result<Vec<RepoRecord>> {
    set_layout_in(&state_home(), ungrouped, groups)
}

pub(crate) fn set_layout_in(
    home: &Path,
    ungrouped: &[PathBuf],
    groups: &[RepoGroup],
) -> Result<Vec<RepoRecord>> {
    let known = known_repos_in(home);
    let mut out: Vec<RepoGroup> = vec![];
    for g in groups {
        let name = check_name(&g.name)?;
        let roots: Vec<PathBuf> = g
            .repos
            .iter()
            .filter_map(|r| repo_order::resolve(&known, r).ok())
            .collect();
        match out.iter_mut().find(|o| o.name == name) {
            Some(o) => o.repos.extend(roots),
            None => out.push(RepoGroup { name, repos: roots }),
        }
    }
    // A repo named twice stays in the first group that names it.
    let mut seen: Vec<PathBuf> = ungrouped
        .iter()
        .filter_map(|r| repo_order::resolve(&known, r).ok())
        .collect();
    for g in &mut out {
        g.repos.retain(|r| {
            let new = !seen.contains(r);
            if new {
                seen.push(r.clone());
            }
            new
        });
    }
    out.retain(|g| !g.repos.is_empty());
    // Repos not named keep their group.
    for (i, g) in saved(home).iter().enumerate() {
        for r in &g.repos {
            if seen.contains(r) || !known.iter().any(|k| &k.root == r) {
                continue;
            }
            match out.iter_mut().find(|o| o.name == g.name) {
                Some(o) => o.repos.push(r.clone()),
                None => out.insert(
                    i.min(out.len()),
                    RepoGroup {
                        name: g.name.clone(),
                        repos: vec![r.clone()],
                    },
                ),
            }
        }
    }
    write_json(&home.join(FILE), &out)?;
    repo_order::set_in(home, &seen)?;
    Ok(known_repos_in(home))
}

/// Files `roots` under `group` (made, last, if new), or takes them out of
/// their group with None.
pub fn assign(roots: &[PathBuf], group: Option<&str>) -> Result<Vec<RepoGroup>> {
    assign_in(&state_home(), roots, group)
}

pub(crate) fn assign_in(home: &Path, roots: &[PathBuf], group: Option<&str>) -> Result<Vec<RepoGroup>> {
    let known = known_repos_in(home);
    let roots = roots
        .iter()
        .map(|r| repo_order::resolve(&known, r))
        .collect::<Result<Vec<_>>>()?;
    let group = group.map(check_name).transpose()?;
    let mut groups = list_in(home);
    for g in &mut groups {
        g.repos.retain(|r| !roots.contains(r));
    }
    if let Some(name) = group {
        match groups.iter_mut().find(|g| g.name == name) {
            Some(g) => g.repos.extend(roots),
            None => groups.push(RepoGroup { name, repos: roots }),
        }
    }
    groups.retain(|g| !g.repos.is_empty());
    write_json(&home.join(FILE), &groups)?;
    Ok(list_in(home))
}

/// Renames a group; into `new` if it exists, which keeps its place.
pub fn rename(old: &str, new: &str) -> Result<Vec<RepoGroup>> {
    rename_in(&state_home(), old, new)
}

pub(crate) fn rename_in(home: &Path, old: &str, new: &str) -> Result<Vec<RepoGroup>> {
    let new = check_name(new)?;
    let mut groups = list_in(home);
    let Some(i) = groups.iter().position(|g| g.name == old) else {
        bail!("no repo group named {old}");
    };
    if let Some(j) = groups.iter().position(|g| g.name == new && g.name != old) {
        let moved = groups.remove(i).repos;
        let j = if j > i { j - 1 } else { j };
        groups[j].repos.extend(moved);
    } else {
        groups[i].name = new;
    }
    write_json(&home.join(FILE), &groups)?;
    Ok(list_in(home))
}

/// Takes every repo out of a group, which then no longer exists.
pub fn ungroup(name: &str) -> Result<Vec<RepoGroup>> {
    ungroup_in(&state_home(), name)
}

pub(crate) fn ungroup_in(home: &Path, name: &str) -> Result<Vec<RepoGroup>> {
    let mut groups = list_in(home);
    let before = groups.len();
    groups.retain(|g| g.name != name);
    if groups.len() == before {
        bail!("no repo group named {name}");
    }
    write_json(&home.join(FILE), &groups)?;
    Ok(list_in(home))
}

/// Moves a group to `index` among the groups (0 is first; past the end: last).
pub fn move_group(name: &str, index: usize) -> Result<Vec<RepoGroup>> {
    move_group_in(&state_home(), name, index)
}

pub(crate) fn move_group_in(home: &Path, name: &str, index: usize) -> Result<Vec<RepoGroup>> {
    let mut groups = list_in(home);
    let Some(i) = groups.iter().position(|g| g.name == name) else {
        bail!("no repo group named {name}");
    };
    let g = groups.remove(i);
    groups.insert(index.min(groups.len()), g);
    write_json(&home.join(FILE), &groups)?;
    Ok(list_in(home))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::backend::Backend;

    fn register(home: &Path, name: &str) -> PathBuf {
        let root = home.join("src").join(name);
        let rec = RepoRecord {
            root: root.clone(),
            name: name.into(),
            backend: Backend::Dir,
            golden_admin: "golden".into(),
            created_at: 0,
        };
        write_json(&home.join("repos").join(name).join("repo.json"), &rec).unwrap();
        root
    }

    fn names(home: &Path) -> Vec<String> {
        known_repos_in(home).into_iter().map(|r| r.name).collect()
    }

    fn groups(home: &Path) -> Vec<(String, Vec<String>)> {
        list_in(home)
            .into_iter()
            .map(|g| {
                let repos = g
                    .repos
                    .iter()
                    .map(|r| r.file_name().unwrap().to_string_lossy().into_owned())
                    .collect();
                (g.name, repos)
            })
            .collect()
    }

    #[test]
    fn without_groups_the_list_is_unchanged() {
        let home = tempfile::tempdir().unwrap();
        let home = home.path();
        for n in ["a", "b", "c"] {
            register(home, n);
        }
        assert_eq!(names(home), ["a", "b", "c"]);
        assert!(list_in(home).is_empty());
    }

    #[test]
    fn ungrouped_repos_come_first_then_each_group_in_order() {
        let home = tempfile::tempdir().unwrap();
        let home = home.path();
        let a = register(home, "a");
        let b = register(home, "b");
        let c = register(home, "c");
        let d = register(home, "d");
        assign_in(home, &[a.clone(), c.clone()], Some("work")).unwrap();
        assign_in(home, std::slice::from_ref(&b), Some("side")).unwrap();
        assert_eq!(names(home), ["d", "a", "c", "b"]);
        assert_eq!(
            groups(home),
            [
                ("work".into(), vec!["a".into(), "c".into()]),
                ("side".into(), vec!["b".into()])
            ]
        );

        move_group_in(home, "side", 0).unwrap();
        assert_eq!(names(home), ["d", "b", "a", "c"]);

        // Moving the last repo out drops the group.
        assign_in(home, &[b], None).unwrap();
        assert_eq!(groups(home).len(), 1);
        assert_eq!(names(home), ["b", "d", "a", "c"]);
        assert!(assign_in(home, &[home.join("nope")], Some("x")).is_err());
        assert!(assign_in(home, &[d], Some(" ")).is_err());
    }

    #[test]
    fn rename_merges_into_an_existing_group_and_ungroup_keeps_the_repos() {
        let home = tempfile::tempdir().unwrap();
        let home = home.path();
        let a = register(home, "a");
        let b = register(home, "b");
        let c = register(home, "c");
        assign_in(home, &[a], Some("one")).unwrap();
        assign_in(home, &[b], Some("two")).unwrap();
        assign_in(home, &[c], Some("three")).unwrap();
        rename_in(home, "three", "3").unwrap();
        assert_eq!(groups(home)[2].0, "3");
        rename_in(home, "one", "3").unwrap();
        assert_eq!(
            groups(home),
            [
                ("two".into(), vec!["b".into()]),
                ("3".into(), vec!["a".into(), "c".into()])
            ]
        );
        ungroup_in(home, "3").unwrap();
        assert_eq!(names(home), ["a", "c", "b"]);
        assert!(ungroup_in(home, "3").is_err());
        assert!(rename_in(home, "nope", "x").is_err());
    }

    #[test]
    fn a_layout_sets_groups_and_order_at_once() {
        let home = tempfile::tempdir().unwrap();
        let home = home.path();
        let a = register(home, "a");
        let b = register(home, "b");
        let c = register(home, "c");
        let d = register(home, "d");
        set_layout_in(
            home,
            std::slice::from_ref(&c),
            &[
                RepoGroup {
                    name: "x".into(),
                    repos: vec![b.clone(), a.clone()],
                },
                // b again, and an unknown root: both skipped.
                RepoGroup {
                    name: "y".into(),
                    repos: vec![b.clone(), home.join("gone")],
                },
            ],
        )
        .unwrap();
        assert_eq!(names(home), ["c", "d", "b", "a"]);
        assert_eq!(groups(home), [("x".into(), vec!["b".into(), "a".into()])]);

        // d, left out, keeps its group.
        assign_in(home, std::slice::from_ref(&d), Some("z")).unwrap();
        set_layout_in(
            home,
            &[],
            &[RepoGroup {
                name: "x".into(),
                repos: vec![a, b, c],
            }],
        )
        .unwrap();
        assert_eq!(names(home), ["a", "b", "c", "d"]);
        assert_eq!(groups(home)[1], ("z".into(), vec!["d".into()]));
    }
}
