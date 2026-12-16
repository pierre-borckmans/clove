import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { InitPreview } from "@/lib/types";
import { PreviewDetails } from "./add-repo-dialog";

const preview: InitPreview = {
  root: "/code/api",
  name: "api",
  initialized: false,
  base: "origin/main",
  base_found: true,
  steps: [{ name: "cargo", tool: "cargo", warm: "cargo build", setup: null }],
  steps_detected: true,
  nested_notes: [],
  copy: [".env.local"],
  exec: "mise",
  image_size: "300G",
  clone_root: "/code/api.clove",
  state: "/code/.clove/repos/api",
  missing_tools: ["cargo"],
  machine: [{ name: "Storage", level: "warn", detail: "Low disk space", fix: null }],
};

describe("Repository setup preview", () => {
  it("keeps build risks and local files visible with storage locations collapsed", () => {
    const html = renderToStaticMarkup(<PreviewDetails p={preview} />);
    const [visible, storage] = html.split("<details");
    expect(visible).toContain("missing from PATH");
    expect(visible).toContain("Low disk space");
    expect(visible).toContain("cargo build");
    expect(visible).toContain(".env.local");
    expect(visible).toContain("mise");
    expect(storage).not.toContain('open=""');
    expect(storage).toContain(preview.clone_root);
    expect(storage).toContain(preview.state);
    expect(storage).toContain(preview.image_size);
  });
});
