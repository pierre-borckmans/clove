use crate::args::{RepoGroupArgs, ReposAction, ReposArgs};
use crate::ctx::Ctx;
use crate::output;
use crate::render::*;
use anstream::eprintln;
use anyhow::{Result, bail};
use clove_core::Clove;

pub fn repos(ctx: &Ctx, a: &ReposArgs) -> Result<()> {
    match &a.action {
        Some(ReposAction::Move { repo, position }) => {
            let root = find_repo(repo)?;
            clove_core::repo_order::move_to(&root, *position as usize - 1)?;
            return managed(ctx);
        }
        Some(ReposAction::Group(g)) => {
            group(g)?;
            return managed(ctx);
        }
        None => {}
    }
    if a.candidates {
        candidates(ctx)
    } else {
        managed(ctx)
    }
}

fn managed(ctx: &Ctx) -> Result<()> {
    let repos: Vec<(clove_core::RepoRecord, Option<clove_core::RepoSummary>)> = clove_core::known_repos()
        .into_iter()
        .map(|r| {
            let s = Clove::open(&r.root).ok().map(|c| c.summary());
            (r, s)
        })
        .collect();
    let groups = clove_core::repo_groups::list();
    if ctx.json {
        let out: Vec<_> = repos
            .iter()
            .map(|(r, s)| output::Repo {
                name: &r.name,
                root: &r.root,
                group: groups
                    .iter()
                    .find(|g| g.repos.contains(&r.root))
                    .map(|g| g.name.as_str()),
                summary: s.as_ref(),
            })
            .collect();
        return output::emit(&out);
    }
    if repos.is_empty() {
        eprintln!("no repos yet. {} in one", paint(BOLD, "clove init"));
        return Ok(());
    }
    let here = Clove::discover(&std::env::current_dir().unwrap_or_default())
        .ok()
        .map(|c| c.root);
    let mut t = Table::new(&["", "REPO", "CLONES", "GOLDEN", "MERGED", "PATH"]);
    let mut last: Option<&str> = None;
    for (r, s) in &repos {
        if let Some(g) = groups.iter().find(|g| g.repos.contains(&r.root))
            && last != Some(g.name.as_str())
        {
            t.section(format!(
                "\n{} {}",
                paint(BOLD, &g.name),
                paint(DIM, g.repos.len().to_string())
            ));
            last = Some(g.name.as_str());
        }
        let dot = if here.as_ref() == Some(&r.root) {
            styled(CYAN, "@")
        } else {
            styled(DIM, " ")
        };
        let (clones, golden, merged) = match s {
            None => (styled(DIM, "-"), styled(RED, "can't open"), styled(DIM, "-")),
            Some(s) => (
                cell(format!("{} ({} mounted)", s.clones, s.mounted)),
                match (s.generation, s.refreshing, s.stale) {
                    (None, _, _) => styled(YELLOW, "not built"),
                    (Some(g), true, _) => styled(CYAN, format!("gen {g} · refreshing")),
                    (Some(g), _, true) => styled(YELLOW, format!("gen {g} · stale")),
                    (Some(g), _, _) => styled(GREEN, format!("gen {g} · fresh")),
                },
                if s.prunable > 0 {
                    styled(GREEN, s.prunable.to_string())
                } else {
                    styled(DIM, "-")
                },
            ),
        };
        t.row(vec![
            dot,
            styled(BOLD, r.name.clone()),
            clones,
            golden,
            merged,
            styled(DIM, tilde(&r.root)),
        ]);
    }
    t.print();
    Ok(())
}

fn group(a: &RepoGroupArgs) -> Result<()> {
    use clove_core::repo_groups;
    if let Some(v) = &a.rename {
        repo_groups::rename(&v[0], &v[1])?;
    } else if let Some(g) = &a.ungroup {
        repo_groups::ungroup(g)?;
    } else if let Some(v) = &a.move_to {
        let Ok(position @ 1..) = v[1].parse::<usize>() else {
            bail!("a position is a number from 1: {}", v[1]);
        };
        repo_groups::move_group(&v[0], position - 1)?;
    } else if a.clear {
        let roots = a.names.iter().map(|n| find_repo(n)).collect::<Result<Vec<_>>>()?;
        repo_groups::assign(&roots, None)?;
    } else {
        let [repos @ .., g] = a.names.as_slice() else {
            unreachable!("clap requires names");
        };
        if repos.is_empty() {
            bail!("name the repos, then the group: clove repos group <REPO>... {g}");
        }
        let roots = repos.iter().map(|n| find_repo(n)).collect::<Result<Vec<_>>>()?;
        repo_groups::assign(&roots, Some(g))?;
    }
    Ok(())
}

/// A managed repo by name, or by a path in it.
fn find_repo(q: &str) -> Result<std::path::PathBuf> {
    let known = clove_core::known_repos();
    let by_name: Vec<_> = known.iter().filter(|r| r.name == q).collect();
    match by_name.as_slice() {
        [r] => return Ok(r.root.clone()),
        [] => {}
        _ => bail!("several repos are named {q}: give its path"),
    }
    if let Ok(c) = Clove::discover(std::path::Path::new(q)) {
        return Ok(c.root);
    }
    let names: Vec<_> = known.iter().map(|r| r.name.as_str()).collect();
    bail!("no repo named {q}; clove manages: {}", names.join(", "))
}

fn candidates(ctx: &Ctx) -> Result<()> {
    let found = clove_core::candidates::find();
    if ctx.json {
        return output::emit(&found);
    }
    if found.is_empty() {
        let roots: Vec<String> = clove_core::candidates::default_roots()
            .iter()
            .map(|r| tilde(r))
            .collect();
        eprintln!(
            "no unmanaged git repos found in {}. {} sets one up",
            if roots.is_empty() {
                "the usual folders".to_string()
            } else {
                roots.join(", ")
            },
            paint(BOLD, "clove init -C <dir>")
        );
        return Ok(());
    }
    let now = clove_core::util::now_unix();
    let mut t = Table::new(&["REPO", "BRANCH", "ACTIVE", "PATH"]);
    for c in &found {
        t.row(vec![
            styled(BOLD, c.name.clone()),
            match &c.branch {
                Some(b) => styled(MAGENTA, b.clone()),
                None => styled(DIM, "(detached)"),
            },
            cell(clove_core::util::human_age(now.saturating_sub(c.active))),
            styled(DIM, tilde(&c.root)),
        ]);
    }
    t.print();
    eprintln!("\n{} sets one up", paint(BOLD, "clove init -C <path>"));
    Ok(())
}
