import { tildify } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Tip, truncated } from "./tip";

export function PathCode({
  path,
  compact = false,
  className,
}: {
  path: string;
  compact?: boolean;
  className?: string;
}) {
  return (
    <Tip content={path} when={truncated}>
      <code
        className={cn(
          "selectable block min-w-0 max-w-full rounded-md border bg-muted/60 font-mono text-[12px] leading-5 text-foreground/90 dark:bg-sidebar",
          compact ? "truncate px-1.5" : "px-3 py-1.5 whitespace-pre-wrap [overflow-wrap:anywhere]",
          className,
        )}
      >
        {tildify(path)}
      </code>
    </Tip>
  );
}
