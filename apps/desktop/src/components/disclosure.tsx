import { memo, type ReactNode, useLayoutEffect, useRef, useState } from "react";

type DisclosureProps = {
  open: boolean;
  children: ReactNode;
  as?: "div" | "li" | "span";
};

// A folded tree can drop its rows immediately. Keep the last open contents through the exit.
const Contents = memo(
  ({ children }: DisclosureProps) => <>{children}</>,
  (_, next) => !next.open,
);

export function Disclosure({ open, children, as: Tag = "div" }: DisclosureProps) {
  const panel = useRef<HTMLElement>(null);
  const [present, setPresent] = useState(open);

  useLayoutEffect(() => {
    if (open || !present) return;
    const transitions = panel.current?.getAnimations() ?? [];
    if (!transitions.length) {
      setPresent(false);
      return;
    }
    let cancelled = false;
    void Promise.allSettled(transitions.map((animation) => animation.finished)).then(() => {
      if (!cancelled) setPresent(false);
    });
    return () => {
      cancelled = true;
    };
  }, [open, present]);

  if (open && !present) setPresent(true);
  const Inner = Tag === "span" ? "span" : "div";
  return (
    <Tag
      ref={(el: HTMLElement | null) => {
        panel.current = el;
      }}
      inert={!open}
      className="disclosure"
    >
      <Inner>{present && <Contents open={open}>{children}</Contents>}</Inner>
    </Tag>
  );
}
