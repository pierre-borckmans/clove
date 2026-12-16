import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import release


class RecordingReleaseTest(unittest.TestCase):
    @patch("release.platform.machine", return_value="arm64")
    @patch("release.platform.system", return_value="Darwin")
    def test_latest_pairs_verified_asset_and_desktop_commit(self, *_):
        tag = "v1.2.3"
        asset = {
            "name": f"clove-{tag}-aarch64-apple-darwin.tar.gz",
            "digest": "sha256:abc",
        }
        info = {"tag_name": tag, "prerelease": False, "draft": False, "assets": [asset]}
        responses = {"releases/latest": info, f"commits/{tag}": {"sha": "abc"}}
        with patch("release.api", side_effect=responses.__getitem__):
            version, selected = release.latest()
            self.assertEqual(selected, asset)
            self.assertEqual(version, {"tag": tag, "commit": "abc"})
            del asset["digest"]
            with self.assertRaisesRegex(RuntimeError, "checksum"):
                release.latest()

    @patch("release.tarfile.open")
    @patch("release.subprocess.run")
    def test_desktop_archive_uses_explicit_commit_or_release(self, run, _):
        with tempfile.TemporaryDirectory() as tmp:
            directory = Path(tmp)
            for version, expected in (
                ({"commit": "abc"}, "abc"),
                ({"commit": "abc", "desktopCommit": "def"}, "def"),
            ):
                release.desktop(directory, version)
                archive = next(c.args[0] for c in run.call_args_list if c.args[0][:2] == ["git", "archive"])
                self.assertEqual(archive[-2:], [expected, "apps/desktop"])
                run.reset_mock()

    def test_bad_checksum_rejected_before_extraction(self):
        with tempfile.TemporaryDirectory() as tmp, patch("release.subprocess.run"):
            directory = Path(tmp)
            (directory / "archive.tar.gz").write_bytes(b"corrupt")
            with self.assertRaisesRegex(RuntimeError, "checksum"):
                release.binary(
                    directory,
                    {"tag": "v1.2.3"},
                    {"name": "archive.tar.gz", "digest": "sha256:abc"},
                )
            self.assertFalse((directory / "clove").exists())

    def test_partial_capture_validated_before_publishing(self):
        with tempfile.TemporaryDirectory() as tmp:
            directory = Path(tmp)
            target = directory / "public"
            target.mkdir()
            existing = target / "diff-cli.cast"
            existing.write_text("original")
            version = {"tag": "v1.2.3", "commit": "abc"}
            (directory / "diff-cli.cast").write_text("new")
            with self.assertRaisesRegex(RuntimeError, "diff-tui"):
                release.publish(
                    directory, target, version, {"diff": ["cli", "tui"]}, False, False
                )
            self.assertEqual(existing.read_text(), "original")
            (directory / "diff-tui.cast").write_text("new")
            release.publish(
                directory, target, version, {"diff": ["cli", "tui"]}, False, False
            )
            self.assertEqual(
                json.loads((target / "versions.json").read_text()),
                {"diff-cli.cast": version, "diff-tui.cast": version},
            )

    def test_mixed_capture_skips_unavailable_surfaces(self):
        with tempfile.TemporaryDirectory() as tmp:
            directory = Path(tmp)
            target = directory / "public"
            version = {"tag": "v1.2.3", "commit": "def"}
            for file in (
                "live.mp4",
                "live.vtt",
                "live.png",
                "diff.mp4",
                "diff.vtt",
                "diff.png",
                "diff-cli.cast",
                "diff-tui.cast",
            ):
                (directory / file).write_text("frame")
            release.publish(
                directory,
                target,
                version,
                {"live": ["app"], "diff": ["cli", "tui", "app"]},
                True,
                False,
            )
            self.assertEqual(
                set(json.loads((target / "versions.json").read_text())),
                {"live.mp4", "diff.mp4", "diff-cli.cast", "diff-tui.cast"},
            )
