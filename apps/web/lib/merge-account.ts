import type { AccountState } from "./store";

function changed(left: unknown, right: unknown) {
  return JSON.stringify(left) !== JSON.stringify(right);
}

function mergeEntries<T>(base: T[], local: T[], remote: T[], key: (entry: T) => string): T[] {
  const original = new Map(base.map((entry) => [key(entry), entry]));
  const current = new Map(local.map((entry) => [key(entry), entry]));
  const merged = new Map(remote.map((entry) => [key(entry), entry]));
  for (const id of original.keys()) {
    if (!current.has(id)) merged.delete(id);
  }
  for (const [id, entry] of current) {
    if (changed(entry, original.get(id))) merged.set(id, entry);
  }
  return [...merged.values()];
}

export function mergeAccount(base: AccountState | undefined, local: AccountState, remote: AccountState): AccountState {
  // Older browsers did not record a baseline. Preserve additions from both
  // copies since those devices cannot distinguish a deletion from an unseen log.
  const merged = { ...remote };
  if (base) {
    for (const key of Object.keys(base) as (keyof AccountState)[]) {
      if (changed(base[key], local[key])) Object.assign(merged, { [key]: local[key] });
    }
    merged.answers = { ...remote.answers };
    for (const key of new Set([...Object.keys(base.answers), ...Object.keys(local.answers)])) {
      if (!changed(base.answers[key], local.answers[key])) continue;
      if (key in local.answers) merged.answers[key] = local.answers[key]!;
      else delete merged.answers[key];
    }
  }
  merged.logs = mergeEntries(base?.logs ?? [], local.logs, remote.logs, (log) => log.id);
  merged.weighIns = mergeEntries(base?.weighIns ?? [], local.weighIns, remote.weighIns, (entry) => entry.date);
  const localList = local.shoppingChecklist;
  const remoteList = remote.shoppingChecklist;
  if (localList && remoteList?.scope === localList.scope) {
    const baseList = base?.shoppingChecklist;
    merged.shoppingChecklist = {
      scope: localList.scope,
      checked: mergeEntries(baseList?.scope === localList.scope ? baseList.checked : [],
        localList.checked, remoteList.checked, (item) => item),
    };
  }
  return merged;
}
