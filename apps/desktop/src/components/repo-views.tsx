import { useNavigate } from "@tanstack/react-router";
import { Gauge, HardDrive, List, Network } from "lucide-react";
import { setPrefs } from "@/lib/prefs";

export const repoViews = [
  { value: "list", label: "List", icon: <List />, command: "Clone list" },
  { value: "map", label: "Map", icon: <Network />, command: "Clone map" },
  { value: "disk", label: "Disk", icon: <HardDrive />, command: "Disk usage" },
  { value: "timings", label: "Timings", icon: <Gauge />, command: "Clone timings" },
] as const;

export type RepoView = (typeof repoViews)[number]["value"];

export function useOpenRepoView() {
  const navigate = useNavigate();
  return async (repoId: string, view: RepoView) => {
    await navigate({
      to: "/repo/$repoId",
      params: { repoId },
      search: (prev: { groups?: string }) => ({ view, groups: prev.groups }),
      // The map fades itself in. A crossfade would freeze it on a blank frame.
      viewTransition: view === "map" ? false : { types: ["fade"] },
    });
    // Every repo opens in the last view picked, Disk and Timings included.
    setPrefs({ repoView: view });
  };
}
