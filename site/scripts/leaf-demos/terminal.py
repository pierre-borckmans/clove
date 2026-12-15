# /// script
# requires-python = ">=3.12"
# dependencies = ["pyte==0.8.2"]
# ///
import argparse
import json
import os
import pty
import re
import select
import shutil
import signal
import subprocess
import tempfile
import termios
import time
from pathlib import Path
from tempfile import TemporaryDirectory

import pyte
import release

HERE = Path(__file__).resolve().parent
SITE = HERE.parents[1]
DESTINATION = SITE / "public" / "demos"
BINARY: Path
OUT: Path


def environment(home):
    return {
        "HOME": str(home),
        "CLOVE_HOME": str(home / ".clove"),
        "XDG_CONFIG_HOME": str(home / ".config"),
        "XDG_DATA_HOME": str(home / ".local/share"),
        "XDG_STATE_HOME": str(home / ".local/state"),
        "XDG_CACHE_HOME": str(home / ".cache"),
        "PATH": os.environ["PATH"],
        "PAGER": "cat",
        "TERM": "xterm-256color",
        "COLORTERM": "truecolor",
        "SHELL": "/bin/bash",
        "LANG": "en_US.UTF-8",
        "GIT_CONFIG_NOSYSTEM": "1",
        "CLOVE_NO_SERVICE": "1",
        "CLOVE_NO_UPDATE_CHECK": "1",
        "CLOVE_NO_AUTO_REFRESH": "1",
    }


def setup(home):
    repo = home / "src/mono"
    repo.mkdir(parents=True)
    env = environment(home)
    (home / ".gitconfig").write_text(
        "[user]\nname = Demo\nemail = demo@example.com\n[init]\ndefaultBranch = main\n"
    )

    def run(*args):
        return subprocess.check_output(args, cwd=repo, env=env, text=True)

    run("git", "init", "-q", "--bare", str(home / "mono.git"))
    run("git", "init", "-q")
    run("git", "remote", "add", "origin", str(home / "mono.git"))
    for folder in ["apps/web", "packages/auth"]:
        (repo / folder).mkdir(parents=True)
        (repo / folder / "package.json").write_text(
            json.dumps({"name": folder.split("/")[1], "private": True})
        )
    (repo / ".gitignore").write_text("build/\n")
    (repo / "apps/web/login.ts").write_text('export const title = "Sign in";\n')
    (repo / "packages/auth/session.ts").write_text("export const maxAge = 3600;\n")
    run("git", "add", ".")
    run("git", "commit", "-qm", "Start login form")
    run("git", "push", "-q", "-u", "origin", "main")
    run("git", "remote", "set-head", "origin", "main")
    run(BINARY, "init", "--yes")
    run(BINARY, "new", "feat/login", "--json")
    clone = Path(run(BINARY, "path", "feat-login").strip())
    if not clone.resolve().is_relative_to(home):
        raise RuntimeError(f"Unexpected clone location: {clone}")
    (clone / "apps/web/login.ts").write_text('export const title = "Use a passkey";\n')
    (clone / "packages/auth/session.ts").write_text("export const maxAge = 7200;\n")
    (clone / "packages/auth/passkey.ts").write_text(
        "export const relyingParty = 'example.com';\n"
    )
    (clone / "build").mkdir()
    (clone / "build/index.js").touch()
    return repo, env, run, clone


class Terminal:
    def __init__(self, repo, env, args, cols, rows):
        self.screen = pyte.Screen(cols, rows)
        self.stream = pyte.ByteStream(self.screen)
        self.raw = bytearray()
        self.pid, self.fd = pty.fork()
        if self.pid == 0:
            try:
                termios.tcsetwinsize(0, (rows, cols))
                os.chdir(repo)
                os.execve(BINARY, [BINARY, *args], env)
            finally:
                os._exit(127)

    def read(self, seconds):
        end = time.monotonic() + seconds
        while (wait := end - time.monotonic()) > 0 and select.select(
            [self.fd], [], [], wait
        )[0]:
            try:
                buf = os.read(self.fd, 65536)
            except OSError:
                break
            if not buf:
                break
            self.raw.extend(buf)
            # Answer the TUI's OSC 11 query with the site's terminal background.
            if b"\x1b]11;?" in buf:
                os.write(self.fd, b"\x1b]11;rgb:0909/1414/0f0f\x1b\\")
            self.stream.feed(buf)

    def close(self):
        if self.pid:
            os.kill(self.pid, signal.SIGTERM)
            os.waitpid(self.pid, 0)
        os.close(self.fd)

    def succeeded(self):
        _, status = os.waitpid(self.pid, 0)
        self.pid = None
        return status == 0

    def press(self, keys, delay=0.3):
        os.write(self.fd, keys.encode())
        self.read(delay)

    def wait(self, needle):
        deadline = time.monotonic() + 8
        while needle not in "\n".join(self.screen.display):
            if time.monotonic() > deadline:
                raise RuntimeError("\n".join(self.screen.display))
            self.read(0.1)

    def __enter__(self):
        return self

    def __exit__(self, *_):
        self.close()


def ansi(line, left, width):
    colors = ["black", "red", "green", "brown", "blue", "magenta", "cyan", "white"]
    out, prev = "", None
    for x in range(left, left + width):
        c = line[x]
        style = (c.fg, c.bg, c.bold, c.reverse)
        if style != prev:
            codes = ["0"]
            for color, base in [(c.fg, 30), (c.bg, 40)]:
                if color in colors:
                    codes.append(str(base + colors.index(color)))
                elif len(color) == 6:
                    codes.append(
                        f"{base + 8};2;" + ";".join(map(str, bytes.fromhex(color)))
                    )
            if c.bold:
                codes.append("1")
            if c.reverse:
                codes.append("7")
            out += "\033[" + ";".join(codes) + "m"
            prev = style
        out += c.data
    return out + "\033[0m"


def strip_ansi(line):
    return re.sub(r"\x1b\[[0-9;]*m", "", line)


def save(name, cols, frames, cues=None):
    rows = max(len(lines) for _, lines in frames)
    header = {"version": 2, "width": cols, "height": rows}
    events = [header]
    for when, lines in frames:
        if any(len(strip_ansi(line)) > cols for line in lines):
            raise ValueError(f"{name} frame at {when}s exceeds {cols} columns")
        pad = (rows - len(lines)) // 2
        events.append(
            [round(when, 3), "o", "\033[2J\033[H" + "\r\n" * pad + "\r\n".join(lines)]
        )
    write_cast(name, events, cues)


def write_cast(name, events, cues):
    cols, rows = events[0]["width"], events[0]["height"]
    # The player can consume a zero-time marker before listeners are attached.
    events.extend([max(0.08, when), "m", label] for when, label in (cues or []))
    events[1:] = sorted(events[1:], key=lambda e: e[0])
    events.append([round(events[-1][0] + 2.8, 3), "o", "\033[0m"])
    path = OUT / (name + ".cast")
    path.write_text("".join(json.dumps(e, ensure_ascii=False) + "\n" for e in events))
    print(path.name, cols, rows, events[-1][0])


def command(repo, env, args, expected, cols, start=0, focus=None):
    with Terminal(repo, env, args.split(), 120, 40) as t:
        t.read(25)
        if not t.succeeded() or expected not in "\n".join(t.screen.display):
            raise RuntimeError("\n".join(t.screen.display))
        n = max(i + 1 for i, line in enumerate(t.screen.display) if line.strip())
        lines = []
        for i, text in enumerate(t.screen.display[:n]):
            end = min(cols, len(text.split(" ~/")[0].split(" (from ")[0]))
            lines.append(ansi(t.screen.buffer[i], 0, end))
        if focus:
            index = next(i for i, s in enumerate(t.screen.display) if focus in s)
            lines = lines[index : index + 5]
    prompt = "\033[33m$\033[0m clove "
    frames = [(start, [prompt])]
    for i in range(1, len(args) + 1):
        frames.append((start + 0.25 + i * 0.042, [prompt + args[:i]]))
    at = frames[-1][0] + 0.45
    for i in range(len(lines)):
        frames.append(
            (
                at + 0.24 * i,
                [prompt + args, "", *lines[: i + 1], *([""] * (len(lines) - i - 1))],
            )
        )
    return [
        (when, lines + [""] * (len(frames[-1][1]) - len(lines)))
        for when, lines in frames
    ]


class Tour:
    def __init__(self, terminal):
        self.t = terminal
        self.events = [
            {
                "version": 2,
                "width": terminal.screen.columns,
                "height": terminal.screen.lines,
            }
        ]
        self.cues = []
        self.at = 0
        terminal.wait("dirty")
        terminal.read(0.35)
        self.show("Select feat-login in the clone list.", hold=2.6)

    def show(self, caption="", hold=1.8):
        if caption:
            self.cues.append((self.at, caption))
        if self.t.raw:
            self.events.append([self.at, "o", self.t.raw.decode()])
            self.t.raw.clear()
        self.at = round(self.at + hold, 2)

    def save(self, name):
        write_cast(name + "-tui", self.events, self.cues)


def record(repo, env, run, clone):
    def cli(name, args, expected, cols):
        save(name + "-cli", cols, command(repo, env, args, expected, cols))

    def tui():
        return Terminal(repo, env, ["tui"], 136, 40)

    cli("checkpoint", "checkpoint feat-login before-refactor", "saved in", 46)
    with tui() as t:
        tour = Tour(t)
        t.press("c")
        t.wait("checkpoint cp-1")
        tour.show("`c` Save the current state as cp-1.")
        tour.save("checkpoint")
    with tui() as t:
        tour = Tour(t)
        t.press("b")
        t.wait("before-refactor")
        tour.show("`b` Open the checkpoint list.")
        t.press("\x1b[B")
        tour.show("`↓` Choose before-refactor.")
        t.press("\r")
        t.wait("is back at")
        tour.show("`Enter` Restore the checkpoint.")
        t.press("b")
        t.wait("before-rewind")
        tour.show(
            "`b` The old state is saved as before-rewind.",
        )
        tour.save("rewind")

    diff = run(BINARY, "diff", "feat-login", "--json")
    frames = command(repo, env, "diff feat-login --packages", "3 files", 40)
    start = round(frames[-1][0] + 2, 2)
    frames.extend(
        command(
            repo,
            env,
            "diff feat-login",
            "maxAge",
            40,
            start,
            "--- a/packages/auth/session.ts",
        )
    )
    save(
        "diff-cli",
        40,
        frames,
        [
            (0, "Group changes by package."),
            (start, "Inspect the patch for session.ts."),
        ],
    )
    with tui() as t:
        tour = Tour(t)
        t.press("v")
        t.wait("files 3")
        tour.show("`v` View the three changed files.")
        t.press("g")
        t.wait("packages 2")
        tour.show("`g` Group the files by package.")
        t.press("\x1b[B")
        tour.show("`↓` Select packages/auth.", 1.2)
        t.press("\r")
        tour.show("`Enter` Expand packages/auth.", 1.45)
        t.press("\x1b[B")
        tour.show("`↓` Select session.ts.", 1.25)
        t.press("s")
        t.wait("7200")
        tour.show("`s` Compare the old and new session limits.")
        tour.save("diff")

    (clone / "apps/web/login.ts").write_text(
        'export const title = "Try another method";\n'
    )
    cli("rewind", "rewind feat-login before-refactor", "restored in", 54)
    cli("fork", "fork feat-login passkey magic-link", "ready in", 49)
    cli("forks", "ls", "magic-link", 48)
    with tui() as t:
        t.wait("passkey")
        tour = Tour(t)
        t.press("\x1b[B")
        inspector = re.search(r"╭ (magic-link|passkey) ", "\n".join(t.screen.display))
        if not inspector:
            raise RuntimeError("Cannot identify the selected fork in the inspector")
        first = inspector[1]
        tour.show(f"`↓` Select the {first} fork.")
        t.press("\x1b[B")
        t.wait(f"╭ {'passkey' if first == 'magic-link' else 'magic-link'} ")
        tour.show("`↓` Both forks include the uncommitted edits.")
        t.press("\x1b[A")
        t.wait(f"╭ {first} ")
        tour.show(f"`↑` Switch back to {first}.")
        tour.save("forks")
    with tui() as t:
        tour = Tour(t)
        t.press("f")
        tour.show("`f` Fork the selected worktree.")
        t.press("\x15")
        for i, k in enumerate("webauthn"):
            t.press(k, 0.09)
            tour.show("Name the fork webauthn." if i == 0 else "", 0.12)
        tour.show(hold=1.3)
        t.press("\r")
        t.wait("forked feat-login")
        t.wait("feat/login-webauthn")
        t.read(0.35)
        tour.show("`Enter` Create the fork with your local edits.")
        tour.save("fork")
    return diff


def capture(app_only):
    home = Path(tempfile.mkdtemp(prefix="clove-demo-")).resolve()
    print(home)
    try:
        repo, env, run, clone = setup(home)
        diff = (
            run(BINARY, "diff", "feat-login", "--json")
            if app_only
            else record(repo, env, run, clone)
        )
    finally:
        if (home / "src/mono/.git").exists() and (home / ".clove/repos").exists():
            subprocess.run(
                [BINARY, "unmount"],
                cwd=home / "src/mono",
                env=environment(home),
                check=True,
            )
        shutil.rmtree(home)
    return diff


def main():
    parser = argparse.ArgumentParser(
        description="Capture the leaf demos in a disposable repository."
    )
    parser.add_argument(
        "--app", action="store_true", help="also capture the desktop tours"
    )
    parser.add_argument(
        "--app-only", action="store_true", help="only regenerate the desktop tours"
    )
    parser.add_argument("leaves", nargs="*", help="only publish these leaf IDs")
    args = parser.parse_args()
    app = args.app or args.app_only
    if app and not shutil.which("ffmpeg"):
        parser.error("install ffmpeg with libx264 to capture app tours")
    with TemporaryDirectory(prefix="clove-recordings-") as directory:
        global OUT, BINARY
        OUT = Path(directory)
        version, asset = release.latest()
        BINARY = release.binary(OUT, version, asset)
        diff = capture(args.app_only)
        if app:
            desktop = release.desktop(OUT, version)
            subprocess.run(
                ["node", HERE / "app.mjs", *args.leaves],
                input=diff,
                text=True,
                check=True,
                env={
                    **os.environ,
                    "DEMO_OUTPUT": directory,
                    "DEMO_DESKTOP": str(desktop),
                    "DEMO_VERSION": version["tag"][1:],
                },
            )
        source = ".mp4" if args.app_only else "-cli.cast"
        leaves = args.leaves or [
            path.name.removesuffix(source) for path in OUT.glob("*" + source)
        ]
        release.publish(OUT, DESTINATION, version, leaves, app, args.app_only)


if __name__ == "__main__":
    main()
