import {
  isWorkListTrack,
  workListTrackContractType,
  type WorkListTrack,
} from "@/lib/workList";

/** Name of Work / site options — optionally limited to one Work Index track. */

export type WorkSiteOption = {
  value: string;
  label: string;
  department?: string;
  location?: string;
  contractType?: string;
};

export function contractsForTrack<T extends { contractType?: string | null }>(
  contracts: T[] = [],
  track?: WorkListTrack | string | null,
): T[] {
  if (!isWorkListTrack(track)) return contracts;
  const type = workListTrackContractType(track);
  return contracts.filter((c) => String(c.contractType || "A") === type);
}

/** Duty sites as dropdown options (shared across Manpower / Construction / Supply). */
export function dutySiteOptions(
  sites: Array<{ name?: string | null; code?: string | null }> = [],
): WorkSiteOption[] {
  const seen = new Set<string>();
  const opts: WorkSiteOption[] = [];
  for (const s of sites) {
    const value = String(s.name || s.code || "").trim();
    if (!value) continue;
    const key = value.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    opts.push({ value, label: value });
  }
  return opts;
}

export function workAndSiteOptions(
  contracts: Array<{
    workName?: string | null;
    clientName?: string | null;
    departmentName?: string | null;
    workLocation?: string | null;
    location?: string | null;
    contractType?: string | null;
  }> = [],
  sites: Array<{ name?: string | null; code?: string | null }> = [],
  track?: WorkListTrack | string | null,
): WorkSiteOption[] {
  const scoped = contractsForTrack(contracts, track);
  const seen = new Set<string>();
  const opts: WorkSiteOption[] = [];

  function push(label: string, extra?: Partial<WorkSiteOption>) {
    const value = String(label || "").trim();
    if (!value) return;
    const key = value.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    opts.push({
      value,
      label: value,
      department: extra?.department || "",
      location: extra?.location || "",
      contractType: extra?.contractType || "",
    });
  }

  for (const c of scoped) {
    push(String(c.workName || c.clientName || "").trim(), {
      department: c.departmentName || "",
      location: c.workLocation || c.location || "",
      contractType: c.contractType || "",
    });
  }

  // Full (untracked) list also includes duty sites as work names
  if (!isWorkListTrack(track)) {
    for (const s of sites) {
      push(String(s.name || s.code || "").trim());
    }
  }

  return opts;
}
