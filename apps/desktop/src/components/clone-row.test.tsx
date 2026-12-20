import type { ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { clone } from "@/test/fixtures";
import { ChangesTip } from "./clone-row";

const text = (el: ReactElement) => renderToStaticMarkup(el).replace(/<[^>]+>/g, "");

describe("changes tooltip", () => {
  it("tells how to see an unmounted clone's changes", () => {
    expect(text(<ChangesTip clone={clone("a", { mounted: false })} />)).toBe("Mount it to see its changes (M)");
  });

  it("offers the diff on a mounted clone", () => {
    expect(text(<ChangesTip clone={clone("a", { mounted: true, ahead: 2 })} />)).toBe(
      "2 commits ahead of baseView changes (D)",
    );
  });
});
