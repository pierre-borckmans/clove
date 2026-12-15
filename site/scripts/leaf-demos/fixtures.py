import json
import re
import subprocess
import sys
from contextlib import contextmanager
from datetime import UTC, datetime


def session(home, clone, branch, title, prefix):
    key = re.sub("[^A-Za-z0-9]", "-", str(clone))
    folder = home / ".claude/projects" / key
    folder.mkdir(parents=True, exist_ok=True)
    session_id = prefix * 8 + "-1111-2222-3333-444444444444"
    meta = {
        "cwd": str(clone),
        "gitBranch": branch,
        "sessionId": session_id,
        "timestamp": datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ"),
    }

    def message(role, content):
        return {**meta, "type": role, "message": {"role": role, "content": content}}

    log = [
        message("user", title),
        message(
            "assistant",
            [
                {
                    "type": "tool_use",
                    "id": "t1",
                    "name": "Bash",
                    "input": {"command": "make gen"},
                }
            ],
        ),
        message(
            "user",
            [
                {
                    "type": "tool_result",
                    "tool_use_id": "t1",
                    "content": "Generated client",
                }
            ],
        ),
    ]
    (folder / (session_id + ".jsonl")).write_text(
        "".join(json.dumps(item, separators=(",", ":")) + "\n" for item in log)
    )


@contextmanager
def dev_server(clone, env):
    code = """import socket,time
s=socket.socket()
s.bind(('127.0.0.1',0))
s.listen()
print(s.getsockname()[1],flush=True)
time.sleep(90)
"""
    (clone / "build/dev.py").write_text(code)
    with subprocess.Popen(
        [sys.executable, "build/dev.py"],
        cwd=clone,
        env=env,
        stdout=subprocess.PIPE,
        text=True,
    ) as server:
        try:
            yield int(server.stdout.readline())
        finally:
            server.terminate()


def reviews(home, env, run):
    folder = home / "bin"
    folder.mkdir()
    gh = folder / "gh"
    gh.write_text(
        f"#!{sys.executable}\n"
        + r"""
import json,re,sys
prs={}
for alias,branch in re.findall(r'(c\d+): pullRequests\(headRefName: "([^"]+)"', " ".join(sys.argv)):
    nodes=[]
    if branch in ["fix/cache","docs/api"]:
        merged=branch=="docs/api"
        job={"__typename":"CheckRun","name":"rust-linux","conclusion":"FAILURE"}
        pr={"number":1437 if merged else 1441,"state":"MERGED" if merged else "OPEN","headRefOid":"abc","title":"API guide" if merged else "Fix cache","isCrossRepository":False,"url":"https://github.com/acme/mono/pull/1437" if merged else "https://github.com/acme/mono/pull/1441"}
        if not merged:
            pr["commits"]={"nodes":[{"commit":{"statusCheckRollup":{"contexts":{"nodes":[job]}}}}]}
        nodes.append(pr)
    prs[alias]={"nodes":nodes}
print(json.dumps({"data":{"repository":prs}}))
"""
    )
    gh.chmod(0o755)
    env["PATH"] = str(folder) + ":" + env["PATH"]
    env["GIT_ALLOW_PROTOCOL"] = "file"
    run("git", "remote", "set-url", "origin", "https://github.com/acme/mono.git")
