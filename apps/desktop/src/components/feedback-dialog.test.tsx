import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Dialog } from "@/components/ui/dialog";
import { FeedbackForm, FeedbackThanks } from "./feedback-dialog";

const noop = () => {};
const DETAILS = "clove 0.1.22 (app)\nos: macOS 26.3 arm64\ndoctor: 6 ok";

function form(over: Partial<Parameters<typeof FeedbackForm>[0]> = {}) {
  return renderToStaticMarkup(
    <Dialog open>
      <FeedbackForm
        message="love the map"
        onMessage={noop}
        email="me@example.com"
        onEmail={noop}
        withDetails
        onWithDetails={noop}
        details={DETAILS}
        showDetails
        onShowDetails={noop}
        error={null}
        sending={false}
        ready
        onSend={noop}
        onCancel={noop}
        {...over}
      />
    </Dialog>,
  );
}

describe("Feedback dialog", () => {
  it("shows the exact details that go with the message", () => {
    const html = form();
    expect(html).toContain("goes privately to clove&#x27;s maintainer");
    expect(html).toContain("love the map");
    expect(html).toContain('value="me@example.com"');
    expect(html).toContain(DETAILS);
    expect(html).not.toContain("line-through");
  });

  it("strikes the details out when they're left out, and keeps the text on an error", () => {
    const html = form({ withDetails: false, error: "couldn't reach feedback.clove.fast" });
    expect(html).toContain("line-through");
    expect(html).toContain('role="alert"');
    expect(html).toContain("couldn&#x27;t reach feedback.clove.fast");
    expect(html).toContain("love the map");
  });

  it("says Sending while it goes, and thanks after", () => {
    expect(form({ sending: true })).toContain("Sending");
    const thanks = renderToStaticMarkup(
      <Dialog open>
        <FeedbackThanks email="me@example.com" />
      </Dialog>,
    );
    expect(thanks).toContain("it&#x27;s sent");
    expect(thanks).toContain("goes to me@example.com");
  });
});
