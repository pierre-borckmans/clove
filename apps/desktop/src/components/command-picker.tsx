import { Command as CommandPrimitive } from "cmdk";
import { Search } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";
import { Command, CommandList } from "@/components/ui/command";

export function CommandPicker({
  children,
  shouldFilter = true,
  ...input
}: ComponentProps<typeof CommandPrimitive.Input> & { children: ReactNode; shouldFilter?: boolean }) {
  return (
    <Command
      label={input["aria-label"] ?? input.placeholder}
      shouldFilter={shouldFilter}
      loop
      className="h-auto min-h-0 rounded-none bg-transparent pt-1"
    >
      <div className="mx-5 flex h-12 shrink-0 items-center gap-2 rounded-lg border bg-background px-3 focus-within:border-ring focus-within:ring-2 focus-within:ring-ring/15">
        <Search className="size-4 shrink-0 text-muted-foreground" />
        <CommandPrimitive.Input
          {...input}
          className="h-full min-w-0 flex-1 bg-transparent text-[14px] outline-none placeholder:text-muted-foreground"
        />
      </div>
      <CommandList className="mt-2 max-h-[min(400px,52vh)] px-4 pb-3 [&_[cmdk-group-heading]]:py-2 [&_[cmdk-group-heading]]:text-[12px] [&_[cmdk-item]]:min-h-10 [&_[cmdk-item]]:gap-3 [&_[cmdk-item]]:rounded-lg [&_[cmdk-item]]:px-3 [&_[cmdk-item]]:py-2 [&_[cmdk-item]]:text-[13px] [&_[cmdk-item][aria-selected=true]]:bg-bottle-soft [&_[cmdk-item][aria-selected=true]_svg]:text-bottle">
        {children}
      </CommandList>
    </Command>
  );
}
