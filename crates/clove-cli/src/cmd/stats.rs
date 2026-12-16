use crate::args::StatsArgs;
use crate::ctx::Ctx;
use crate::output;
use crate::render::*;
use anstream::println;
use anyhow::Result;
use clove_core::stats::{FAST_MS, RERAN_MS};

pub fn stats(ctx: &Ctx, a: &StatsArgs) -> Result<()> {
    let repos = ctx.targets(a.all_repos)?;
    let rows = repos.iter().map(|c| output::RepoStats::load(c, a.limit));
    if ctx.json {
        return output::emit(&rows.collect::<Vec<_>>());
    }
    let now = clove_core::util::now_unix();
    for (i, row) in rows.enumerate() {
        if i > 0 {
            println!();
        }
        let s = &row.stats;
        if s.clones == 0 {
            println!("{}  {}", paint(BOLD, &row.repo), paint(DIM, "no clones made yet"));
        } else {
            println!(
                "{}  {} clone{} · median {} · p90 {} · {} of {} under {}",
                paint(BOLD, &row.repo),
                s.clones,
                plural(s.clones),
                paint(BOLD, secs(s.median_ms)),
                secs(s.p90_ms),
                s.fast,
                s.clones,
                secs(FAST_MS),
            );
        }
        if let Some(m) = s.clean_median_ms {
            println!(
                "  {} median {} when no setup step had to rerun",
                paint(GREEN, "clove itself:"),
                paint(BOLD, secs(m)),
            );
        }
        if s.reran > 0 {
            println!(
                "  {} {} of {} reran setup (over {}): the branch changed what the golden image had set up",
                paint(YELLOW, "setup:"),
                s.reran,
                s.clones,
                secs(RERAN_MS),
            );
        }
        if let Some(g) = s.golden_median_ms {
            println!(
                "  {} {} build{} logged · median {}",
                paint(DIM, "golden:"),
                s.golden_builds,
                plural(s.golden_builds),
                secs(g),
            );
        }
        if !row.operations.is_empty() {
            println!();
            let mut table = Table::new(&["OPERATION", "RUNS", "MEDIAN", "P90", "LATEST", "WHEN"]);
            for op in &row.operations {
                let latest = op.recent.first();
                table.row(vec![
                    styled(BOLD, op.operation.replace('_', " ")),
                    cell(op.runs.to_string()),
                    cell(secs(op.median_ms)),
                    cell(secs(op.p90_ms)),
                    cell(latest.map(|t| secs(t.total_ms)).unwrap_or_default()),
                    styled(
                        DIM,
                        latest
                            .map(|t| clove_core::history::ago(now.saturating_sub(t.at)))
                            .unwrap_or_default(),
                    ),
                    styled(
                        DIM,
                        latest
                            .and_then(|t| t.method.as_deref())
                            .map(|m| format!("({m})"))
                            .unwrap_or_default(),
                    ),
                ]);
            }
            table.print();
        }
        if s.clones == 0 {
            continue;
        }
        println!("\n  {}", paint(DIM, "CLONE CREATION (median when the step ran)"));
        // Bars are on the scale of a clone that reran nothing, so clove's own
        // steps stay readable; a rerun step past it overflows with ▸.
        let scale = s.clean_median_ms.unwrap_or(s.median_ms).max(1.0);
        let name_w = s.steps.iter().map(|x| x.step.len()).max().unwrap_or(4);
        for x in &s.steps {
            if x.max_ms < 5.0 {
                continue;
            }
            let cells = ((x.median_ms / scale) * 24.0).round().max(1.0) as usize;
            let bar = if cells > 24 {
                format!("{}▸", "█".repeat(24))
            } else {
                "█".repeat(cells)
            };
            let runs = if x.runs < s.clones {
                paint(DIM, format!("  in {} of {} clones", x.runs, s.clones))
            } else {
                String::new()
            };
            let style = if x.step.starts_with("setup ") {
                YELLOW
            } else {
                CYAN
            };
            println!(
                "  {:<name_w$}  {:>6}  {}  {}{runs}",
                x.step,
                secs(x.median_ms),
                paint(DIM, format!("p90 {:>6}", secs(x.p90_ms))),
                paint(style, bar),
            );
        }
        if row.created.is_empty() {
            continue;
        }
        println!("\n  {}", paint(DIM, "RECENT CLONES"));
        let mut t = Table::new(&["WHEN", "NAME", "TOTAL", "MOUNT", "CHECKOUT", "SETUP", "OTHER"]);
        for e in &row.created {
            let step = |name: &str| e.timings.iter().find(|t| t.step == name).map(|t| t.ms);
            let fmt = |ms: Option<f64>| ms.map(secs).unwrap_or_else(|| "–".into());
            let total_style = if e.total_ms < FAST_MS {
                GREEN
            } else if e.reran() {
                YELLOW
            } else {
                RED
            };
            let other = e.untimed_ms()
                + e.timings
                    .iter()
                    .filter(|t| {
                        !["mount", "checkout"].contains(&t.step.as_str()) && !t.step.starts_with("setup ")
                    })
                    .map(|t| t.ms)
                    .sum::<f64>();
            t.row(vec![
                styled(DIM, clove_core::history::ago(now.saturating_sub(e.at))),
                styled(BOLD, e.name.clone()),
                styled(total_style, secs(e.total_ms)),
                cell(fmt(step("mount"))),
                cell(fmt(step("checkout"))),
                if e.reran() {
                    styled(YELLOW, secs(e.setup_ms()))
                } else {
                    cell(secs(e.setup_ms()))
                },
                styled(DIM, secs(other)),
            ]);
        }
        t.print();
    }
    Ok(())
}
