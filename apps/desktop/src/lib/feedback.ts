// The feedback form's draft. It outlives the dialog (and a reload) until it's
// sent, so closing the dialog by accident loses nothing.

/** As clove_core::feedback. */
export const MAX_MESSAGE = 5000;

export type Draft = {
  message: string;
  /** null: not touched yet, so the remembered email fills it. */
  email: string | null;
  details: boolean;
};

const KEY = "clove.feedbackDraft";
const EMPTY: Draft = { message: "", email: null, details: true };

let draft: Draft = read();

function read(): Draft {
  try {
    return { ...EMPTY, ...JSON.parse(localStorage.getItem(KEY) ?? "{}") };
  } catch {
    return EMPTY;
  }
}

export function getDraft(): Draft {
  return draft;
}

export function saveDraft(p: Partial<Draft>) {
  draft = { ...draft, ...p };
  try {
    localStorage.setItem(KEY, JSON.stringify(draft));
  } catch {
    // Private mode or no storage: the draft lasts as long as the window.
  }
}

export function clearDraft() {
  draft = EMPTY;
  try {
    localStorage.removeItem(KEY);
  } catch {}
}

/** Why it can't go yet, or null. Same rules as the service, checked first. */
export function problem(message: string, email: string): string | null {
  const n = [...message.trim()].length;
  if (n > MAX_MESSAGE)
    return `That's ${n.toLocaleString("en")} characters; the limit is ${MAX_MESSAGE.toLocaleString("en")}.`;
  const e = email.trim();
  if (e && (e.length > 254 || !e.includes("@") || /\s/.test(e))) return "That email address doesn't look right.";
  return null;
}
