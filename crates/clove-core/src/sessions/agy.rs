//! Antigravity CLI (`agy`): conversations are SQLite databases of protobuf
//! steps, which clove doesn't decode. Its `conversation_summaries.db` lists
//! each conversation's id, title, workspace folders and last change (read
//! with the `sqlite3` command, read only), and agy writes a readable copy of
//! each conversation to `brain/<id>/.system_generated/logs/transcript_full.jsonl`:
//! one step per line, `USER_INPUT`, `PLANNER_RESPONSE` (text, thinking,
//! tool calls without ids) and `GENERIC` (a tool's output, in call order).
//! The scan reads those tool calls too, for the clones they name or make.
//! agy records no git branch.

use super::conv::{self, Ev, Item, Reader};
use super::{Ctx, Facts, LogFile, Resume, Scan, SessionSource, parse_time};
use serde::Deserialize;
use std::io::BufRead;
use std::path::{Path, PathBuf};

pub const SOURCE: SessionSource = SessionSource {
    id: "agy",
    bin: "agy",
    root,
    logs,
    scan: Scan::Whole(read),
    titles: None,
    conversation: Some(Reader { relevant, parse }),
    transcript: Some(transcript),
    resume: Some(resume),
    live: None,
    procs: &["agy"],
};

const DB: &str = "conversation_summaries.db";
const TRANSCRIPT: &str = ".system_generated/logs/transcript_full.jsonl";

fn root(home: &Path) -> PathBuf {
    home.join(".gemini/antigravity-cli")
}

/// The summaries database. Its WAL (while agy runs) and the transcripts of
/// the window count toward its size and age: a transcript can grow while
/// the database stays the same.
fn logs(root: &Path, since: u64) -> Vec<LogFile> {
    let db = root.join(DB);
    let Ok(m) = std::fs::metadata(&db) else {
        return vec![];
    };
    let mut size = m.len();
    let mut mtime = super::mtime_of(&m);
    let wal = std::fs::metadata(root.join(format!("{DB}-wal")));
    let transcripts = super::dirs_in(&root.join("brain"))
        .into_iter()
        .filter_map(|d| std::fs::metadata(d.join(TRANSCRIPT)).ok())
        .filter(|t| super::mtime_of(t) >= since);
    for t in wal.into_iter().chain(transcripts) {
        size += t.len();
        mtime = mtime.max(super::mtime_of(&t));
    }
    if mtime < since {
        return vec![];
    }
    vec![LogFile {
        path: db,
        size,
        mtime,
    }]
}

#[derive(Deserialize)]
struct Row {
    conversation_id: String,
    #[serde(default)]
    title: String,
    #[serde(default)]
    preview: String,
    #[serde(default)]
    workspace_uris: String,
    #[serde(default)]
    last_modified_time: String,
    #[serde(default)]
    last_user_input_time: String,
    #[serde(default)]
    parent_conversation_id: String,
    #[serde(default)]
    step_count: u32,
}

/// None when sqlite3 fails: its output isn't "no conversations".
fn read(path: &Path, ctx: &Ctx) -> Option<Vec<Facts>> {
    let sqlite = crate::util::which("sqlite3")?;
    let query = |uri: &str| {
        let out = std::process::Command::new(&sqlite)
            .args(["-readonly", "-json", uri])
            .arg(
                "select conversation_id, title, preview, workspace_uris, last_modified_time, \
                 last_user_input_time, parent_conversation_id, step_count from conversation_summaries",
            )
            .output()
            .ok()?;
        out.status
            .success()
            .then(|| String::from_utf8_lossy(&out.stdout).into_owned())
    };
    let uri = format!("file:{}?mode=ro", path.display());
    // Read only, a WAL database won't open while its -wal and -shm are gone
    // (agy deletes them when it closes it). Then the file holds every
    // commit, and nobody writes it: read it as immutable.
    let wal = path.with_file_name(format!("{DB}-wal"));
    let json = query(&uri).or_else(|| {
        if wal.exists() {
            None
        } else {
            query(&format!("{uri}&immutable=1"))
        }
    })?;
    let mut facts = rows(&json)?;
    for f in &mut facts {
        let t = transcript(path, &f.id);
        if std::fs::metadata(&t).is_ok_and(|m| super::mtime_of(&m) >= ctx.since) {
            tool_calls(f, ctx, &t);
        }
    }
    Some(facts)
}

/// Feeds a transcript's tool calls, and their outputs, to `f`. Outputs come
/// without call ids: each answers the oldest call still waiting.
fn tool_calls(f: &mut Facts, ctx: &Ctx, path: &Path) {
    let Ok(file) = std::fs::File::open(path) else {
        return;
    };
    let mut waiting = std::collections::VecDeque::new();
    for line in std::io::BufReader::new(file).split(b'\n') {
        let Ok(line) = line else { break };
        if conv::has(&line, b"\"type\":\"PLANNER_RESPONSE\"") {
            let Ok(st) = serde_json::from_slice::<Step>(&line) else {
                continue;
            };
            let at = parse_time(&st.created_at);
            for (i, c) in st.tool_calls.iter().enumerate() {
                let id = format!("step-{}-{i}", st.step_index);
                f.tool_input(ctx, &id, &c.args.to_string(), at);
                waiting.push_back(id);
            }
        } else if conv::has(&line, b"\"type\":\"GENERIC\"") {
            let Some(id) = waiting.pop_front() else {
                continue;
            };
            // Only a `clove new` waits for its output: skip parsing the rest.
            if f.pending.iter().any(|(c, _)| *c == id)
                && let Ok(st) = serde_json::from_slice::<Step>(&line)
            {
                f.tool_result(ctx, &id, st.content.as_deref().unwrap_or_default());
            }
        }
    }
}

/// Facts from `sqlite3 -json` rows (nothing at all when there are none).
fn rows(json: &str) -> Option<Vec<Facts>> {
    let json = json.trim();
    let rows: Vec<Row> = if json.is_empty() {
        vec![]
    } else {
        serde_json::from_str(json).ok()?
    };
    let facts = rows
        .into_iter()
        .map(|r| {
            let mut f = Facts {
                id: r.conversation_id,
                parent: Some(r.parent_conversation_id).filter(|p| !p.is_empty()),
                ..Default::default()
            };
            f.set_title(&r.title, false);
            f.prompt(&r.preview);
            f.prompts = r.step_count.min(f.prompts.max(1));
            f.seen(parse_time(&r.last_user_input_time));
            f.seen(parse_time(&r.last_modified_time));
            let dirs: Vec<String> = serde_json::from_str(&r.workspace_uris).unwrap_or_default();
            for d in dirs {
                let d = d.strip_prefix("file://").unwrap_or(&d);
                f.in_dir(d, None);
            }
            f
        })
        .collect();
    Some(facts)
}

/// `agy --conversation <id>` in its workspace folder.
fn resume(f: &Facts, _log: &Path) -> Option<Resume> {
    Some(Resume {
        session: f.id.clone(),
        program: "agy".into(),
        args: vec!["--conversation".into(), f.id.clone()],
        cwd: PathBuf::from(f.cwd.as_ref()?),
    })
}

fn transcript(log: &Path, id: &str) -> PathBuf {
    log.parent()
        .unwrap_or(log)
        .join("brain")
        .join(id)
        .join(TRANSCRIPT)
}

fn relevant(l: &[u8]) -> bool {
    conv::has(l, b"\"type\":\"USER_INPUT\"")
        || conv::has(l, b"\"type\":\"PLANNER_RESPONSE\"")
        || conv::has(l, b"\"type\":\"GENERIC\"")
}

#[derive(Deserialize)]
struct Step {
    #[serde(rename = "type", default)]
    ty: String,
    #[serde(default)]
    step_index: u64,
    #[serde(default)]
    created_at: String,
    #[serde(default)]
    content: Option<String>,
    #[serde(default)]
    thinking: Option<String>,
    #[serde(default)]
    tool_calls: Vec<Call>,
}

#[derive(Deserialize)]
struct Call {
    #[serde(default)]
    name: String,
    #[serde(default)]
    args: serde_json::Value,
}

/// The text between `<tag>` and `</tag>`, else all of it.
fn inside(s: &str, tag: &str) -> String {
    let (open, close) = (format!("<{tag}>"), format!("</{tag}>"));
    match (s.find(&open), s.find(&close)) {
        (Some(a), Some(b)) if b > a => s[a + open.len()..b].trim().to_string(),
        _ => s.trim().to_string(),
    }
}

fn parse(raw: &[u8]) -> Vec<Ev> {
    let Ok(st) = serde_json::from_slice::<Step>(raw) else {
        return vec![];
    };
    let at = parse_time(&st.created_at);
    let mut out = vec![];
    match st.ty.as_str() {
        "USER_INPUT" => {
            let t = inside(st.content.as_deref().unwrap_or_default(), "USER_REQUEST");
            if !t.is_empty() {
                out.push(Ev::Item(Item::User { text: t, at }));
            }
        }
        "PLANNER_RESPONSE" => {
            if let Some(t) = st.thinking.filter(|t| !t.trim().is_empty()) {
                out.push(Ev::Item(Item::Thinking {
                    text: conv::clip(&t, 4000),
                    at,
                }));
            }
            if let Some(t) = st.content.filter(|t| !t.trim().is_empty()) {
                out.push(Ev::Item(Item::Assistant { text: t, at }));
            }
            for (i, c) in st.tool_calls.iter().enumerate() {
                out.push(Ev::Item(conv::tool_item(
                    &format!("step-{}-{i}", st.step_index),
                    &c.name,
                    &c.args.to_string(),
                    at,
                )));
            }
        }
        "GENERIC" => {
            // Drop the "Created At:"/"Completed At:" header.
            let body: Vec<&str> = st
                .content
                .as_deref()
                .unwrap_or_default()
                .lines()
                .skip_while(|l| l.starts_with("Created At:") || l.starts_with("Completed At:"))
                .collect();
            out.push(Ev::Result {
                id: String::new(),
                text: body.join("\n"),
                error: false,
                agent: None,
            });
        }
        _ => {}
    }
    out
}

#[cfg(test)]
mod tests {
    #[test]
    fn rows_become_facts() {
        let json = r#"[{"conversation_id":"c1","title":"Fix the parser","preview":"fix it",
            "workspace_uris":"[\"file:///w/repo.clove/feat-a/repo\"]",
            "last_modified_time":"2026-11-22 15:40:34.5+00:00","last_user_input_time":"0001-01-01 00:00:00+00:00",
            "parent_conversation_id":"","step_count":12}]"#;
        let f = super::rows(json).unwrap();
        assert_eq!(f.len(), 1);
        assert_eq!(f[0].id, "c1");
        assert_eq!(f[0].title.as_deref(), Some("Fix the parser"));
        assert_eq!(f[0].cwd.as_deref(), Some("/w/repo.clove/feat-a/repo"));
        assert!(f[0].last_at > 0);
        assert_eq!(f[0].parent, None);
    }

    #[test]
    fn transcripts_read_with_results_in_call_order() {
        let t = tempfile::tempdir().unwrap();
        let log = t.path().join(super::DB);
        let path = super::transcript(&log, "c1");
        std::fs::create_dir_all(path.parent().unwrap()).unwrap();
        let lines = [
            r#"{"step_index":0,"type":"USER_INPUT","created_at":"2026-11-27T11:00:00Z","content":"<USER_REQUEST>\nfix it\n</USER_REQUEST>\n<ADDITIONAL_METADATA>x</ADDITIONAL_METADATA>"}"#,
            r#"{"step_index":1,"type":"PLANNER_RESPONSE","created_at":"2026-11-27T11:00:01Z","content":"Looking.","thinking":"hm","tool_calls":[{"name":"run_command","args":{"CommandLine":"ls","WaitMsBeforeAsync":5000,"toolSummary":"List files"}},{"name":"view_file","args":{"path":"/w/a.rs"}}]}"#,
            r#"{"step_index":2,"type":"GENERIC","created_at":"2026-11-27T11:00:02Z","content":"Created At: x\nCompleted At: y\na.rs"}"#,
            r#"{"step_index":3,"type":"GENERIC","created_at":"2026-11-27T11:00:03Z","content":"fn main() {}"}"#,
        ];
        std::fs::write(&path, lines.join("\n") + "\n").unwrap();
        let tr = super::conv::Transcript::with(&path, super::SOURCE.conversation.unwrap()).unwrap();
        let p = tr.page(None, 10).unwrap();
        assert_eq!(p.items.len(), 5, "{:#?}", p.items);
        assert!(matches!(&p.items[0], super::Item::User { text, .. } if text == "fix it"));
        assert!(matches!(&p.items[3], super::Item::Tool { result: Some(r), .. } if r == "a.rs"));
        assert!(
            matches!(&p.items[3], super::Item::Tool { input, detail, view: Some(super::conv::ToolView::Shell { command }), .. }
                if input == "ls" && detail == "ls" && command == "ls"),
            "agy's run_command is a shell call: {:#?}",
            p.items[3]
        );
        assert!(
            matches!(&p.items[4], super::Item::Tool { input, result: Some(r), .. } if input == "/w/a.rs" && r == "fn main() {}")
        );
    }

    #[test]
    fn file_tools_show_their_file() {
        use super::conv::{ToolView, tool_item};
        let read = tool_item(
            "1",
            "read_file",
            r#"{"Path":"/w/a.rs","StartLine":1,"EndLine":9}"#,
            0,
        );
        assert!(
            matches!(&read, super::Item::Tool { input, .. } if input == "/w/a.rs"),
            "{read:#?}"
        );
        let edit = tool_item(
            "2",
            "edit_file",
            r#"{"Path":"/w/a.rs","Target":"a","Replacement":"b"}"#,
            0,
        );
        assert!(
            matches!(&edit, super::Item::Tool { view: Some(ToolView::Edit { path, old, new }), .. }
                if path == "/w/a.rs" && old == "a" && new == "b"),
            "{edit:#?}"
        );
        let write = tool_item(
            "3",
            "write_file",
            r#"{"Path":"/w/b.rs","Content":"x","Overwrite":true}"#,
            0,
        );
        assert!(
            matches!(&write, super::Item::Tool { view: Some(ToolView::Write { path, content }), .. }
                if path == "/w/b.rs" && content == "x"),
            "{write:#?}"
        );
    }

    #[test]
    fn transcript_tool_calls_link_clones() {
        let t = tempfile::tempdir().unwrap();
        let root = t.path().join("w/repo.clove");
        let r = root.display();
        let ctx = super::Ctx::new(std::slice::from_ref(&root), t.path(), 0);
        let path = t.path().join("transcript_full.jsonl");
        let calls = serde_json::json!([
            {"name": "update_steps", "args": {"steps": []}},
            {"name": "run_command", "args": {"CommandLine": "cd /w/repo && clove new feat-x --json"}},
        ]);
        let lines = [
            serde_json::json!({"step_index": 1, "type": "PLANNER_RESPONSE", "created_at": "2026-12-22T12:48:30Z", "tool_calls": calls}),
            serde_json::json!({"step_index": 2, "type": "GENERIC", "content": "Created At: x\nOK"}),
            serde_json::json!({"step_index": 3, "type": "GENERIC", "content": format!("Created At: x\nCommand output:\n{{\r\n  \"path\": \"{r}/feat-x/repo\"\r\n}}")}),
            serde_json::json!({"step_index": 4, "type": "PLANNER_RESPONSE", "tool_calls": [
                {"name": "read_file", "args": {"Path": format!("{r}/feat-y/repo/README.md")}},
                {"name": "read_file", "args": {"Path": format!("{r}/feat-y/repo/src/lib.rs"), "StartLine": 1}},
            ]}),
            serde_json::json!({"step_index": 5, "type": "GENERIC", "content": format!("{r}/feat-z/repo")}),
        ];
        let text: Vec<String> = lines.iter().map(|l| l.to_string()).collect();
        std::fs::write(&path, text.join("\n") + "\n").unwrap();

        let mut f = super::Facts::default();
        super::tool_calls(&mut f, &ctx, &path);
        assert_eq!(f.made.len(), 1, "{f:#?}");
        assert_eq!(f.made[0].name.as_deref(), Some("feat-x"));
        assert_eq!(f.made[0].path, Some(format!("{r}/feat-x")));
        assert!(f.made[0].at > 0);
        assert_eq!(f.mentions.get(&format!("{r}/feat-y")), Some(&2));
        assert!(
            !f.mentions.contains_key(&format!("{r}/feat-z")),
            "outputs aren't mentions"
        );
        assert!(f.pending.is_empty());
    }

    #[test]
    fn transcripts_count_toward_the_database_size() {
        let t = tempfile::tempdir().unwrap();
        std::fs::write(t.path().join(super::DB), b"db").unwrap();
        let tr = super::transcript(&t.path().join(super::DB), "c1");
        std::fs::create_dir_all(tr.parent().unwrap()).unwrap();
        std::fs::write(&tr, b"line\n").unwrap();
        let logs = super::logs(t.path(), 0);
        assert_eq!(logs.len(), 1);
        assert_eq!(logs[0].size, 2 + 5);
        assert_eq!(super::logs(t.path(), u64::MAX).len(), 0);
    }

    /// A WAL database agy has closed (no -wal, no -shm) still reads; a
    /// broken one is a failure, not an empty list.
    #[test]
    fn closed_wal_databases_read_and_failures_say_so() {
        let Some(sqlite) = crate::util::which("sqlite3") else {
            return;
        };
        let t = tempfile::tempdir().unwrap();
        let db = t.path().join(super::DB);
        let ok = std::process::Command::new(sqlite)
            .arg(&db)
            .arg(
                "pragma journal_mode=wal; create table conversation_summaries(conversation_id, title, preview, \
                 workspace_uris, last_modified_time, last_user_input_time, parent_conversation_id, step_count); \
                 insert into conversation_summaries values('c1', 'Fix it', 'fix', '[\"file:///w/a\"]', \
                 '2026-11-22 15:40:34+00:00', '', '', 3);",
            )
            .output()
            .unwrap();
        assert!(ok.status.success(), "{ok:?}");
        for ext in ["-wal", "-shm"] {
            let _ = std::fs::remove_file(t.path().join(format!("{}{ext}", super::DB)));
        }
        let ctx = super::Ctx::new(&[], t.path(), 0);
        let f = super::read(&db, &ctx).expect("a closed WAL database reads");
        assert_eq!(f.len(), 1);
        assert_eq!(f[0].cwd.as_deref(), Some("/w/a"));

        std::fs::write(&db, b"not a database").unwrap();
        assert_eq!(super::read(&db, &ctx), None);
        assert_eq!(super::rows(""), Some(vec![]));
        assert_eq!(super::rows("garbage"), None);
    }
}
