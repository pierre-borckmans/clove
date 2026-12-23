import { describe, expect, it } from "vitest";
import { clearDraft, getDraft, MAX_MESSAGE, problem, saveDraft } from "./feedback";

describe("feedback draft", () => {
  it("keeps what was typed until it's cleared", () => {
    saveDraft({ message: "the map is great" });
    saveDraft({ email: "me@example.com", details: false });
    expect(getDraft()).toEqual({ message: "the map is great", email: "me@example.com", details: false });
    clearDraft();
    expect(getDraft()).toEqual({ message: "", email: null, details: true });
  });

  it("checks the message and email as the service does", () => {
    expect(problem("hi", "")).toBeNull();
    expect(problem("hi", "me@example.com")).toBeNull();
    expect(problem("hi", "nope")).toContain("email");
    expect(problem("x".repeat(MAX_MESSAGE + 1), "")).toContain("the limit is 5,000");
  });
});
