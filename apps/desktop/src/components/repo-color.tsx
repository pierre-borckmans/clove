import { Check, Pipette } from "lucide-react";
import { DropdownMenu as Menu } from "radix-ui";
import { useState } from "react";
import { HexColorPicker } from "react-colorful";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenuItem } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { PALETTE } from "@/lib/groups";
import { useMachine } from "@/lib/machine";
import { setPrefs, usePrefs } from "@/lib/prefs";
import type { RepoRef } from "@/lib/types";
import { cn } from "@/lib/utils";

const isHex = (s: string) => /^#[0-9a-f]{6}$/i.test(s);
function ink(hex: string) {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const v = Number.parseInt(hex.slice(i, i + 2), 16) / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.179 ? "#000" : "#fff";
}

export function CustomRepoColor({ repo, close }: { repo: RepoRef; close: () => void }) {
  const { color, choose } = useRepoColor(repo.root);
  const initial = isHex(color) ? color : (PALETTE[color] ?? PALETTE.bottle);
  const [input, setInput] = useState(initial);
  const [hex, setHex] = useState(initial);
  const valid = isHex(input);
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) close();
      }}
    >
      <DialogContent width="sm" className="sm:max-w-[328px] gap-4">
        <DialogTitle>Repository color</DialogTitle>
        <DialogDescription className="flex items-center gap-2 text-foreground">
          <span
            className="grid size-6 shrink-0 place-items-center rounded-md border text-xs font-semibold uppercase"
            style={{ background: hex, color: ink(hex) }}
          >
            {repo.name[0]}
          </span>
          <span className="truncate">{repo.name}</span>
        </DialogDescription>
        <HexColorPicker
          className="!w-full !h-44"
          color={hex}
          onChange={(value) => {
            setInput(value);
            setHex(value);
          }}
        />
        <form
          className="flex items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (valid) {
              choose(hex);
              close();
            }
          }}
        >
          <Input
            aria-label="Hex color"
            aria-invalid={!valid}
            className="font-mono"
            value={input}
            onChange={(e) => {
              const v = e.target.value.replace(/^#?/, "#");
              setInput(v);
              if (isHex(v)) setHex(v);
            }}
          />
          <Button type="submit" disabled={!valid}>
            Save color
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function useRepoColor(root: string) {
  const { repoColors } = usePrefs();
  const key = JSON.stringify([useMachine(), root]);
  const color = repoColors[key];
  return {
    color,
    choose: (value: string) => {
      const next = { ...repoColors };
      if (value === "auto") delete next[key];
      else next[key] = value;
      setPrefs({ repoColors: next });
    },
  };
}

export function RepoColorMenu({ repo, onCustom }: { repo: RepoRef; onCustom: () => void }) {
  const { color, choose } = useRepoColor(repo.root);
  return (
    <>
      <Menu.RadioGroup value={color ?? "auto"} onValueChange={choose} aria-label="Repository color" className="p-2">
        <div className="mb-2 flex items-center justify-between gap-1">
          <Menu.Label className="truncate text-[12px] font-medium text-muted-foreground">Repository color</Menu.Label>
          <Menu.RadioItem
            value="auto"
            className="flex items-center gap-1 rounded px-1 py-0.5 text-[12px] text-muted-foreground outline-none data-[highlighted]:bg-accent data-[state=checked]:text-bottle"
          >
            <Menu.ItemIndicator>
              <Check className="size-3" />
            </Menu.ItemIndicator>{" "}
            Automatic
          </Menu.RadioItem>
        </div>
        <div className="flex justify-between">
          {Object.entries(PALETTE).map(([id, hex]) => (
            <Menu.RadioItem
              key={id}
              value={id}
              aria-label={id}
              textValue={id}
              title={id}
              className="flex size-[21px] items-center justify-center rounded-full text-white outline-none ring-offset-2 ring-offset-popover data-[highlighted]:ring-1 data-[highlighted]:ring-foreground/60"
              style={{ backgroundColor: hex }}
            >
              <Menu.ItemIndicator>
                <Check className="size-3.5" strokeWidth={3} />
              </Menu.ItemIndicator>
            </Menu.RadioItem>
          ))}
        </div>
      </Menu.RadioGroup>
      <DropdownMenuItem onSelect={onCustom}>
        <Pipette /> Custom color…
        {isHex(color) && <span className="ml-auto size-4 rounded-full border" style={{ background: color }} />}
      </DropdownMenuItem>
    </>
  );
}

export function RepoMark({
  root,
  name,
  active,
  className,
}: {
  root: string;
  name: string;
  active?: boolean;
  className?: string;
}) {
  const { color } = useRepoColor(root);
  const tint = PALETTE[color];
  let h = 0;
  for (const c of name) h = (h * 31 + c.charCodeAt(0)) % 360;
  const hues = [36, 132, 178, 232, 300, 75, 265, 150, 195, 72, 326];
  const hue = hues[h % hues.length];
  return (
    <span
      className={cn(
        "flex size-[20px] shrink-0 items-center justify-center rounded-[6px] text-[11px] font-semibold uppercase leading-none",
        className,
      )}
      style={
        isHex(color)
          ? { background: color, color: ink(color), boxShadow: "inset 0 0 0 1px var(--border)" }
          : {
              background: tint
                ? `color-mix(in oklab, ${tint} ${active ? 48 : 26}%, transparent)`
                : `oklch(0.69 0.11 ${hue} / ${active ? 0.34 : 0.2})`,
              color: `color-mix(in oklab, ${tint ?? `oklch(0.64 0.16 ${hue})`} 55%, var(--foreground))`,
            }
      }
    >
      {name.slice(0, 1)}
    </span>
  );
}
