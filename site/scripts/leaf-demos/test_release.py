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
                release.publish(directory, target, version, ["diff"], False, False)
            self.assertEqual(existing.read_text(), "original")
            (directory / "diff-tui.cast").write_text("new")
            release.publish(directory, target, version, ["diff"], False, False)
            self.assertEqual(
                json.loads((target / "versions.json").read_text()),
                {"diff-cli.cast": version, "diff-tui.cast": version},
            )
