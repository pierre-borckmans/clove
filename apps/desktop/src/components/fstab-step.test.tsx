import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { TooltipProvider } from "@/components/ui/tooltip";
import { FstabOffer } from "./fstab-step";

const plan = {
  line: "/home/ada/.clove/repos/app-1/pool.btrfs /home/ada/code/clones btrfs loop,user,noauto,exec 0 0",
  folder: "/home/ada/code/clones",
  command: "printf '\\n%s\\n' '...' | sudo tee -a /etc/fstab",
};

const render = (failure: { why: string; command: string } | null) =>
  renderToStaticMarkup(
    <TooltipProvider>
      <FstabOffer plan={plan} failure={failure} />
    </TooltipProvider>,
  );

describe("fstab offer", () => {
  it("says why it needs the password and where clones go without the line", () => {
    const html = render(null);
    expect(html).toContain("clove needs your password to add a line to");
    expect(html).toContain("/etc/fstab");
    expect(html).toContain("/home/ada/code/clones");
    expect(html).toContain("/run/media");
    expect(html).not.toContain("wasn’t added");
  });

  it("shows the terminal command when pkexec couldn't ask", () => {
    const html = render({ why: "no polkit authentication agent is running", command: plan.command });
    expect(html).toContain("The line wasn’t added: no polkit authentication agent is running.");
    expect(html).toContain("sudo tee -a /etc/fstab");
  });
});
