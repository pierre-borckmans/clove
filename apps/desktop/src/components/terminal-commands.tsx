import { Copy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { copyText } from "@/lib/queries";
import { Tip } from "./tip";

type Command = { command: string; hint?: string };

export function TerminalCommands({ commands }: { commands: Command[] }) {
  return (
    <div className="@container mt-2 divide-y divide-border/70 rounded-lg border bg-muted/60 text-[12px] leading-5 dark:bg-sidebar">
      {commands.map(({ command, hint }) => (
        <div key={command} className="flex items-center gap-2 py-1.5 pr-2 pl-3">
          <span aria-hidden className="self-start pt-0.5 font-mono text-bottle select-none">
            $
          </span>
          <div className="flex min-w-0 flex-1 flex-col py-0.5 @min-[440px]:flex-row @min-[440px]:items-center @min-[440px]:gap-4">
            <pre className="selectable min-w-0 flex-1 font-mono whitespace-pre-wrap text-foreground [overflow-wrap:anywhere]">
              <code>{command}</code>
            </pre>
            {hint && <span className="text-muted-foreground">{hint}</span>}
          </div>
          <Tip content="Copy command">
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              className="text-muted-foreground hover:text-bottle"
              aria-label={`Copy ${command}`}
              onClick={() => void copyText(command, "Command copied")}
            >
              <Copy className="size-3.5" />
            </Button>
          </Tip>
        </div>
      ))}
    </div>
  );
}
