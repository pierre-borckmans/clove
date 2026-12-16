import hashlib
import json
import platform
import re
import shutil
import subprocess
import tarfile
from pathlib import Path

REPO = "pierre-borckmans/clove"


def api(path):
    return json.loads(subprocess.check_output(["gh", "api", f"repos/{REPO}/{path}"]))


def latest():
    release = api("releases/latest")
    tag = release["tag_name"]
    if (
        not re.fullmatch(r"v\d+\.\d+\.\d+", tag)
        or release["prerelease"]
        or release["draft"]
    ):
        raise RuntimeError(f"Unexpected Clove release {tag}")
    arch = {"arm64": "aarch64", "aarch64": "aarch64", "x86_64": "x86_64"}[
        platform.machine()
    ]
    system = {"Darwin": "apple-darwin", "Linux": "unknown-linux-gnu"}[platform.system()]
    filename = f"clove-{tag}-{arch}-{system}.tar.gz"
    asset = next((a for a in release["assets"] if a["name"] == filename), None)
    if not asset or not asset.get("digest"):
        raise RuntimeError(f"Missing release binary or checksum for {filename}")
    commit = api(f"commits/{tag}")["sha"]
    print(f"Recording Clove {tag} ({commit[:10]})", flush=True)
    return {"tag": tag, "commit": commit}, asset


def binary(directory, release, asset):
    archive = directory / asset["name"]
    subprocess.run(
        [
            "gh",
            "release",
            "download",
            release["tag"],
            "--repo",
            REPO,
            "--pattern",
            archive.name,
            "--output",
            archive,
        ],
        check=True,
    )
    digest = hashlib.sha256(archive.read_bytes()).hexdigest()
    if asset["digest"] != f"sha256:{digest}":
        raise RuntimeError("Clove binary download failed checksum verification")
    path = directory / "clove"
    with (
        tarfile.open(archive) as files,
        files.extractfile(archive.name.removesuffix(".tar.gz") + "/clove") as source,
        path.open("wb") as target,
    ):
        shutil.copyfileobj(source, target)
    path.chmod(0o755)
    reported = subprocess.check_output([path, "--version"], text=True).strip()
    if reported != f"clove {release['tag'][1:]}":
        raise RuntimeError(f"Unexpected release binary version: {reported}")
    return path


def desktop(directory, release):
    sha = release.get("desktopCommit", release["commit"])

    def git(*args, check=True):
        return subprocess.run(
            ["git", *args], cwd=Path(__file__).resolve().parents[3], check=check
        )

    if git("cat-file", "-e", f"{sha}^{{commit}}", check=False).returncode:
        git(
            "fetch",
            "--no-tags",
            "--no-write-fetch-head",
            f"https://github.com/{REPO}.git",
            sha,
        )
    archive = directory / "desktop.tar"
    git("archive", "--output", archive, sha, "apps/desktop")
    with tarfile.open(archive) as files:
        files.extractall(directory, filter="data")
    root = directory / "apps/desktop"
    subprocess.run(
        ["pnpm", "install", "--frozen-lockfile", "--ignore-scripts"],
        cwd=root,
        check=True,
    )
    subprocess.run(
        ["pnpm", "exec", "playwright", "install", "chromium", "--only-shell"],
        cwd=root,
        check=True,
    )
    return root


def publish(directory, destination, release, leaves, app, app_only):
    files = []
    for name, entry in leaves.items():
        if not app_only:
            files.extend(
                directory / f"{name}-{surface}.cast"
                for surface in ("cli", "tui")
                if surface in entry
            )
        if app:
            files.extend(
                directory / (name + suffix) for suffix in (".mp4", ".png", ".vtt")
            )
    if not files:
        raise RuntimeError("No recordings were produced")
    for path in files:
        if path.parent != directory or not path.is_file() or not path.stat().st_size:
            raise RuntimeError(f"Missing recording {path.name}")
    destination.mkdir(parents=True, exist_ok=True)
    manifest = destination / "versions.json"
    versions = json.loads(manifest.read_text()) if manifest.exists() else {}
    for path in files:
        shutil.copyfile(path, destination / path.name)
        if path.suffix in (".cast", ".mp4"):
            versions[path.name] = release
    manifest.write_text(json.dumps(versions, sort_keys=True, indent=2) + "\n")
