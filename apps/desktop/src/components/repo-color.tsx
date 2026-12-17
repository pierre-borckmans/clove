import { Check, ImageIcon, LoaderCircle, Pipette } from "lucide-react";
import { DropdownMenu as Menu } from "radix-ui";
import { type CSSProperties, useState } from "react";
import { HexColorPicker } from "react-colorful";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import {
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { PALETTE } from "@/lib/groups";
import { useMachine } from "@/lib/machine";
import { setPrefs, usePrefs } from "@/lib/prefs";
import { useRepoIconSrc, useRepoIcons } from "@/lib/queries";
import type { RepoRef } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Tip } from "./tip";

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
  const { icon } = useRepoIcon(repo.root);
  const { data: iconData } = useRepoIconSrc(repo.root, icon);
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
          {icon && iconData ? (
            // The mark as the sidebar will draw it: a logo shows the colour behind it, an app icon covers it.
            <IconTile
              icon={iconData}
              tile={{ background: hex, boxShadow: "inset 0 0 0 1px var(--border)" }}
              className="size-6 rounded-md"
            />
          ) : (
            <span
              className="grid size-6 shrink-0 place-items-center rounded-md border text-xs font-semibold uppercase"
              style={{ background: hex, color: ink(hex) }}
            >
              {repo.name[0]}
            </span>
          )}
          <span className="truncate">{repo.name}</span>
        </DialogDescription>
        {iconData?.fill && (
          <p className="-mt-2 text-[12px] leading-snug text-muted-foreground">
            Its icon covers the whole mark, so this color shows only where the letter or a logo would sit on it.
          </p>
        )}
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

/** The tracked image picked as a repo's mark, per machine; none by default. */
function useRepoIcon(root: string) {
  const { repoIcons } = usePrefs();
  const key = JSON.stringify([useMachine(), root]);
  return {
    icon: repoIcons[key] as string | undefined,
    choose: (path: string | null) => {
      const next = { ...repoIcons };
      if (path) next[key] = path;
      else delete next[key];
      setPrefs({ repoIcons: next });
    },
  };
}

/**
 * "Icon" in a repo's menu: the images the repo tracks that look like its
 * icon (favicons, logos, app icons), found when the menu opens, and Letter,
 * the default.
 */
export function RepoIconSub({ repo }: { repo: RepoRef }) {
  const { icon } = useRepoIcon(repo.root);
  return (
    <DropdownMenuSub>
      <DropdownMenuSubTrigger>
        <ImageIcon className="size-4 text-muted-foreground" /> Icon
        <span className="ml-auto pl-3 text-[11.5px] text-muted-foreground">{icon ? fileName(icon) : "Letter"}</span>
      </DropdownMenuSubTrigger>
      <DropdownMenuSubContent className="w-[232px] p-1.5">
        <RepoIconChoices repo={repo} />
      </DropdownMenuSubContent>
    </DropdownMenuSub>
  );
}

const fileName = (p: string) => p.slice(p.lastIndexOf("/") + 1);

/** The icon choices, in the Icon submenu or the menu a click on the mark opens. */
export function RepoIconChoices({ repo }: { repo: RepoRef }) {
  const { icon, choose } = useRepoIcon(repo.root);
  // Previews sit on the repo's own tile, as they will in the sidebar.
  const { color } = useRepoColor(repo.root);
  const { data: found, isLoading, error } = useRepoIcons(repo.root);
  // A picked icon the repo no longer has still shows, so it can be unpicked.
  const paths = [...new Set([...(found ?? []).map((c) => c.path), ...(icon && found ? [icon] : [])])];
  return (
    <>
      <p className="px-1.5 pt-0.5 pb-1.5 text-[12px] font-medium text-muted-foreground">Found in {repo.name}</p>
      {isLoading ? (
        <p className="flex items-center gap-2 px-1.5 pb-2 text-[12px] text-muted-foreground">
          <LoaderCircle className="size-3.5 animate-spin" /> Looking for icons…
        </p>
      ) : error ? (
        <p className="px-1.5 pb-2 text-[12px] text-muted-foreground">Couldn't look: {String(error)}</p>
      ) : paths.length === 0 ? (
        <p className="px-1.5 pb-2 text-[12px] leading-snug text-muted-foreground">
          No favicon, logo or app icon tracked in this repo.
        </p>
      ) : (
        <div className="grid grid-cols-5 gap-1 pb-1">
          {paths.map((p) => (
            <Tip key={p} content={<IconPath root={repo.root} path={p} />}>
              <DropdownMenuItem
                aria-label={p}
                onSelect={() => choose(p)}
                className={cn(
                  "relative flex aspect-square items-center justify-center rounded-md p-1.5",
                  icon === p && "bg-bottle-soft ring-1 ring-bottle/60 ring-inset",
                )}
              >
                <IconImage root={repo.root} path={p} tile={letterStyle(color, repo.name)} className="size-full" />
                {icon === p && (
                  <span className="absolute -top-0.5 -right-0.5 flex size-3.5 items-center justify-center rounded-full bg-bottle text-white">
                    <Check className="!size-2.5" strokeWidth={3} />
                  </span>
                )}
              </DropdownMenuItem>
            </Tip>
          ))}
        </div>
      )}
      <DropdownMenuSeparator />
      <DropdownMenuItem onSelect={() => choose(null)}>
        <RepoLetter root={repo.root} name={repo.name} />
        Letter
        {!icon && <Check className="ml-auto size-3.5" />}
      </DropdownMenuItem>
    </>
  );
}

function IconPath({ root, path }: { root: string; path: string }) {
  const { isError } = useRepoIconSrc(root, path);
  return isError ? `${path} · couldn't read it` : path;
}

function IconImage({
  root,
  path,
  tile,
  className,
}: {
  root: string;
  path: string;
  tile?: CSSProperties;
  className?: string;
}) {
  const { data: icon, isError } = useRepoIconSrc(root, path);
  if (isError) return <span className={cn("rounded bg-foreground/5", className)} />;
  if (!icon) return <span className={cn("animate-pulse rounded bg-foreground/5", className)} />;
  return <IconTile icon={icon} tile={tile} className={cn("rounded-[22%]", className)} />;
}

/**
 * A trimmed icon in a mark's square: edge to edge when it fills its square
 * (an app icon), else centered on a soft tile with room around it (a logo).
 */
function IconTile({
  icon,
  tile,
  className,
}: {
  icon: { src: string; fill: boolean };
  tile?: CSSProperties;
  className?: string;
}) {
  return (
    <span
      className={cn("flex shrink-0 items-center justify-center overflow-hidden", className)}
      style={icon.fill ? undefined : (tile ?? { background: "color-mix(in oklab, var(--foreground) 7%, transparent)" })}
    >
      <img
        src={icon.src}
        alt=""
        draggable={false}
        className={cn("object-contain", icon.fill ? "size-full" : "size-[72%]")}
      />
    </span>
  );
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
            <Tip key={id} content={id}>
              <Menu.RadioItem
                value={id}
                aria-label={id}
                textValue={id}
                className="flex size-[21px] items-center justify-center rounded-full text-white outline-none ring-offset-2 ring-offset-popover data-[highlighted]:ring-1 data-[highlighted]:ring-foreground/60"
                style={{ backgroundColor: hex }}
              >
                <Menu.ItemIndicator>
                  <Check className="size-3.5" strokeWidth={3} />
                </Menu.ItemIndicator>
              </Menu.RadioItem>
            </Tip>
          ))}
          {isHex(color) && (
            // The custom colour in use, next to the presets.
            <Tip content={`Custom ${color}`}>
              <Menu.RadioItem
                value={color}
                aria-label={`Custom ${color}`}
                textValue={color}
                className="flex size-[21px] items-center justify-center rounded-full outline-none ring-1 ring-border ring-offset-2 ring-offset-popover data-[highlighted]:ring-foreground/60"
                style={{ backgroundColor: color, color: ink(color) }}
              >
                <Menu.ItemIndicator>
                  <Check className="size-3.5" strokeWidth={3} />
                </Menu.ItemIndicator>
              </Menu.RadioItem>
            </Tip>
          )}
        </div>
      </Menu.RadioGroup>
      <DropdownMenuItem onSelect={onCustom}>
        <Pipette /> Custom color…
        {isHex(color) && <span className="ml-auto font-mono text-[11.5px] text-muted-foreground">{color}</span>}
      </DropdownMenuItem>
    </>
  );
}

export function RepoMark(props: { root: string; name: string; active?: boolean; className?: string }) {
  const { icon } = useRepoIcon(props.root);
  const { data } = useRepoIconSrc(props.root, icon);
  const { color } = useRepoColor(props.root);
  if (icon && data)
    return (
      <IconTile
        icon={data}
        tile={letterStyle(color, props.name, props.active)}
        className={cn("size-[20px] rounded-[6px]", props.className)}
      />
    );
  return <RepoLetter {...props} />;
}

/** The letter tile's colours: the picked colour, a custom hex, or a hue from the name. */
function letterStyle(color: string | undefined, name: string, active?: boolean): CSSProperties {
  const tint = color ? PALETTE[color] : undefined;
  let h = 0;
  for (const c of name) h = (h * 31 + c.charCodeAt(0)) % 360;
  const hues = [36, 132, 178, 232, 300, 75, 265, 150, 195, 72, 326];
  const hue = hues[h % hues.length];
  return color && isHex(color)
    ? { background: color, color: ink(color), boxShadow: "inset 0 0 0 1px var(--border)" }
    : {
        background: tint
          ? `color-mix(in oklab, ${tint} ${active ? 48 : 26}%, transparent)`
          : `oklch(0.69 0.11 ${hue} / ${active ? 0.34 : 0.2})`,
        color: `color-mix(in oklab, ${tint ?? `oklch(0.64 0.16 ${hue})`} 55%, var(--foreground))`,
      };
}

/** The repo's first letter on its colour: the mark unless an icon is picked. */
function RepoLetter({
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
  return (
    <span
      className={cn(
        "flex size-[20px] shrink-0 items-center justify-center rounded-[6px] text-[11px] font-semibold uppercase leading-none",
        className,
      )}
      style={letterStyle(color, name, active)}
    >
      {name.slice(0, 1)}
    </span>
  );
}
