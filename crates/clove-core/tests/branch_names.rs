//! Branch-name checks and suggestions against git itself. The table is
//! shared with the app's TypeScript port (`apps/desktop/src/lib/branch-name.ts`).

use clove_core::repo::{branch_suggestion, is_valid_branch, sanitize_name};
use serde::Deserialize;
use std::path::Path;

#[derive(Deserialize)]
struct Case {
    raw: String,
    valid: bool,
    suggestion: String,
    name: String,
}

fn git_accepts(b: &str) -> bool {
    clove_core::util::command("git")
        .args(["check-ref-format", "--branch", b])
        .current_dir(std::env::temp_dir())
        .output()
        .unwrap()
        .status
        .success()
}

#[test]
fn branch_names_match_git_and_the_apps_table() {
    let path = Path::new(env!("CARGO_MANIFEST_DIR")).join("../../apps/desktop/src/lib/branch-names.json");
    let cases: Vec<Case> = serde_json::from_str(&std::fs::read_to_string(path).unwrap()).unwrap();
    for c in cases {
        let raw = c.raw.as_str();
        assert_eq!(is_valid_branch(raw), c.valid, "valid: {raw:?}");
        // `@` is git's shorthand for HEAD, and `git branch HEAD` is refused.
        if raw != "@" && raw != "HEAD" {
            assert_eq!(git_accepts(raw), c.valid, "git: {raw:?}");
        }
        let s = branch_suggestion(raw);
        assert_eq!(s, c.suggestion, "suggestion: {raw:?}");
        assert_eq!(sanitize_name(&s), c.name, "name: {raw:?}");
        if !s.is_empty() {
            assert!(
                is_valid_branch(&s) && git_accepts(&s),
                "invalid suggestion {s:?} for {raw:?}"
            );
        }
    }
}
