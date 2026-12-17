import { type ReactElement, type ReactNode, useState } from "react";
import { Tooltip, TooltipContent, TooltipTrigger } from "./ui/tooltip";

/**
 * The app's one tooltip, around any element: `<Tip content="…"><button/></Tip>`.
 * Use it where hovering tells something the screen doesn't: what a dot or
 * number means, a shortcut, an exact time, a full path. Never repeat a
 * visible label. No content: the child as it is.
 *
 * `when` decides as the pointer arrives whether it's worth showing, from the
 * trigger element: `truncated` for text that may be cut off, `labelHidden`
 * for an icon whose label hides on narrow windows.
 */
export function Tip({
  content,
  children,
  side,
  align,
  when,
}: {
  content: ReactNode;
  children: ReactElement;
  side?: "top" | "right" | "bottom" | "left";
  align?: "start" | "center" | "end";
  when?: (el: HTMLElement) => boolean;
}) {
  const [allowed, setAllowed] = useState(!when);
  const [open, setOpen] = useState(false);
  if (content === null || content === undefined || content === false || content === "") return children;
  const check = (e: { currentTarget: EventTarget }) => {
    if (when) setAllowed(when(e.currentTarget as HTMLElement));
  };
  return (
    <Tooltip open={open && allowed} onOpenChange={setOpen}>
      <TooltipTrigger asChild onPointerEnter={check} onFocus={check}>
        {children}
      </TooltipTrigger>
      <TooltipContent side={side} align={align}>
        {content}
      </TooltipContent>
    </Tooltip>
  );
}

/** Whether the element, or a `.truncate` inside it, is cut off. */
export function truncated(el: HTMLElement): boolean {
  const cut = (x: Element) => x.scrollWidth > x.clientWidth + 1 || x.scrollHeight > x.clientHeight + 1;
  return cut(el) || [...el.querySelectorAll(".truncate")].some(cut);
}

/** Whether the element's text label is hidden, leaving only its icon. */
export function labelHidden(el: HTMLElement): boolean {
  return [...el.querySelectorAll("span")].every((s) => s.offsetWidth === 0 || !s.textContent?.trim());
}
