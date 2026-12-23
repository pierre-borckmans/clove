import { useQuery } from "@tanstack/react-query";
import { Check, ChevronRight, Loader, TriangleAlert } from "lucide-react";
import { type KeyboardEvent, type RefObject, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { api } from "@/lib/api";
import { clearDraft, getDraft, MAX_MESSAGE, problem, saveDraft } from "@/lib/feedback";
import { setUi, useUi } from "@/lib/ui";
import { cn } from "@/lib/utils";
import { Disclosure } from "./disclosure";
import { Shortcut } from "./shortcut";

/** How long the thank-you shows before the dialog closes itself. */
const THANKS_MS = 2600;

const close = () => setUi({ feedback: false });

type Phase = { kind: "edit"; error: string | null } | { kind: "sending" } | { kind: "sent"; email: string | null };

/**
 * A private note to the maintainer (`clove feedback`). The draft lives in
 * lib/feedback.ts until it's sent, so closing the dialog loses nothing; a
 * failed send keeps it and says why.
 */
export function FeedbackDialog() {
  const open = useUi((s) => s.feedback);
  const defaults = useQuery({
    queryKey: ["feedback-defaults"],
    queryFn: api.feedbackDefaults,
    enabled: open,
    staleTime: 60_000,
  });
  const [message, setMessage] = useState(getDraft().message);
  const [email, setEmail] = useState(getDraft().email);
  const [withDetails, setWithDetails] = useState(getDraft().details);
  const [showDetails, setShowDetails] = useState(false);
  const [phase, setPhase] = useState<Phase>({ kind: "edit", error: null });
  const text = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (!open) return;
    const d = getDraft();
    setMessage(d.message);
    setEmail(d.email);
    setWithDetails(d.details);
    setShowDetails(false);
    setPhase({ kind: "edit", error: null });
  }, [open]);

  useEffect(() => {
    if (phase.kind !== "sent") return;
    const t = window.setTimeout(close, THANKS_MS);
    return () => window.clearTimeout(t);
  }, [phase]);

  const shownEmail = email ?? defaults.data?.email ?? "";
  const details = defaults.data?.details ?? null;
  const invalid = problem(message, shownEmail);
  const ready = !!message.trim() && !invalid && (!withDetails || details !== null);

  const send = async () => {
    if (!ready || phase.kind === "sending") return;
    setPhase({ kind: "sending" });
    const sentEmail = shownEmail.trim() || null;
    try {
      await api.sendFeedback({
        message: message.trim(),
        email: sentEmail,
        details: withDetails ? details : null,
        screenshot: null,
      });
      clearDraft();
      void defaults.refetch();
      setPhase({ kind: "sent", email: sentEmail });
    } catch (e) {
      setPhase({ kind: "edit", error: String(e) });
    }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && close()}>
      <DialogContent
        width="lg"
        onOpenAutoFocus={(e) => {
          e.preventDefault();
          const t = text.current;
          t?.focus();
          t?.setSelectionRange(t.value.length, t.value.length);
        }}
      >
        {phase.kind === "sent" ? (
          <FeedbackThanks email={phase.email} />
        ) : (
          <FeedbackForm
            textRef={text}
            message={message}
            onMessage={(m) => {
              setMessage(m);
              saveDraft({ message: m });
              if (phase.kind === "edit" && phase.error) setPhase({ kind: "edit", error: null });
            }}
            email={shownEmail}
            onEmail={(e) => {
              setEmail(e);
              saveDraft({ email: e });
            }}
            withDetails={withDetails}
            onWithDetails={(on) => {
              setWithDetails(on);
              saveDraft({ details: on });
            }}
            details={details}
            showDetails={showDetails}
            onShowDetails={setShowDetails}
            error={phase.kind === "edit" ? (phase.error ?? (message.trim() ? invalid : null)) : null}
            sending={phase.kind === "sending"}
            ready={ready}
            onSend={() => void send()}
            onCancel={close}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

export function FeedbackForm({
  textRef,
  message,
  onMessage,
  email,
  onEmail,
  withDetails,
  onWithDetails,
  details,
  showDetails,
  onShowDetails,
  error,
  sending,
  ready,
  onSend,
  onCancel,
}: {
  textRef?: RefObject<HTMLTextAreaElement | null>;
  message: string;
  onMessage: (m: string) => void;
  email: string;
  onEmail: (e: string) => void;
  withDetails: boolean;
  onWithDetails: (on: boolean) => void;
  /** null while it's being read. */
  details: string | null;
  showDetails: boolean;
  onShowDetails: (open: boolean) => void;
  error: string | null;
  sending: boolean;
  ready: boolean;
  onSend: () => void;
  onCancel: () => void;
}) {
  const length = [...message].length;
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      onSend();
    }
  };
  return (
    <div className="flex flex-col gap-5" onKeyDown={onKeyDown}>
      <div className="flex flex-col gap-2 pr-6">
        <DialogTitle>Send feedback</DialogTitle>
        <DialogDescription>
          It goes privately to clove's maintainer, who reads every message. Leave an email if you'd like a reply.
        </DialogDescription>
      </div>

      <div className="flex flex-col gap-2.5">
        <div className="relative">
          <textarea
            ref={textRef}
            value={message}
            onChange={(e) => onMessage(e.target.value)}
            placeholder="What's working, what isn't, what you wish clove did"
            aria-label="Your feedback"
            rows={7}
            disabled={sending}
            className={cn(
              "block min-h-[150px] w-full resize-y rounded-lg border border-input bg-transparent px-3 py-2.5 text-[13.5px] leading-relaxed shadow-xs outline-none transition-[color,box-shadow] placeholder:text-muted-foreground disabled:opacity-60 dark:bg-input/30",
              "focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50",
            )}
          />
          {length > MAX_MESSAGE * 0.8 && (
            <span
              className={cn(
                "pointer-events-none absolute right-2.5 bottom-2 text-[11px] tabular-nums",
                length > MAX_MESSAGE ? "text-destructive" : "text-muted-foreground",
              )}
            >
              {length.toLocaleString("en")} / {MAX_MESSAGE.toLocaleString("en")}
            </span>
          )}
        </div>
        <Input
          type="email"
          value={email}
          onChange={(e) => onEmail(e.target.value)}
          placeholder="Email for a reply (optional)"
          aria-label="Email for a reply"
          spellCheck={false}
          autoCapitalize="off"
          autoCorrect="off"
          disabled={sending}
          className="h-9 text-[13px]"
        />
      </div>

      <div className="rounded-lg border">
        <div className="flex items-center gap-3 px-3 py-2.5">
          <label htmlFor="feedback-details" className="min-w-0 flex-1 text-[13px]">
            Include app details
            <span className="block text-[12px] text-muted-foreground">
              Version, OS and a health summary. No paths, repo or branch names.
            </span>
          </label>
          <button
            type="button"
            aria-expanded={showDetails}
            onClick={() => onShowDetails(!showDetails)}
            className="flex shrink-0 items-center gap-1 rounded-md px-1.5 py-1 text-[12px] text-muted-foreground transition-colors hover:bg-foreground/[0.06] hover:text-foreground"
          >
            <ChevronRight className={cn("size-3.5 transition-transform", showDetails && "rotate-90")} />
            {showDetails ? "Hide" : "Show"}
          </button>
          <Switch id="feedback-details" checked={withDetails} onCheckedChange={onWithDetails} disabled={sending} />
        </div>
        <Disclosure open={showDetails}>
          <pre
            className={cn(
              "selectable mx-3 mb-3 overflow-x-auto rounded-md bg-muted/60 px-3 py-2.5 font-mono text-[11.5px] leading-[1.6] text-muted-foreground transition-opacity",
              !withDetails && "line-through opacity-50",
            )}
          >
            {details ?? "Reading…"}
          </pre>
        </Disclosure>
      </div>

      {error && (
        <div
          role="alert"
          className="flex gap-2.5 rounded-lg border border-amber/30 bg-amber/[0.07] px-3 py-2.5 text-[12.5px] leading-relaxed"
        >
          <TriangleAlert className="mt-0.5 size-4 shrink-0 text-amber" />
          <div className="selectable">{error}</div>
        </div>
      )}

      <div className="flex items-center gap-2">
        <span className="mr-auto flex items-center gap-1.5 text-[12px] text-muted-foreground">
          <Shortcut keys="mod+enter" /> to send
        </span>
        <Button variant="ghost" className="h-8 text-[13px]" onClick={onCancel}>
          Cancel
        </Button>
        <Button className="h-8 min-w-[84px] text-[13px]" disabled={!ready || sending} onClick={onSend}>
          {sending ? (
            <>
              <Loader className="size-3.5 animate-spin" /> Sending
            </>
          ) : (
            "Send"
          )}
        </Button>
      </div>
    </div>
  );
}

export function FeedbackThanks({ email }: { email: string | null }) {
  return (
    <div className="flex flex-col items-center gap-3 py-8 text-center">
      <span className="flex size-11 items-center justify-center rounded-full bg-bottle-soft text-bottle">
        <Check className="size-5" strokeWidth={2.5} />
      </span>
      <DialogTitle className="text-[17px]">Thanks, it's sent</DialogTitle>
      <DialogDescription className="max-w-[340px]">
        {email ? `If there's a reply, it goes to ${email}.` : "Every message gets read."}
      </DialogDescription>
    </div>
  );
}
