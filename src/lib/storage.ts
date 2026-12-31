const CAPS_KEY = "loadline:staff-caps:v1";

function capStorage(): Storage | null {
  try {
    if (typeof localStorage === "undefined") return null;
    return localStorage;
  } catch {
    return null;
  }
}

export function loadStaffCaps(): Record<string, number> {
  const store = capStorage();
  if (!store) return {};
  try {
    const raw = store.getItem(CAPS_KEY);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    const out: Record<string, number> = {};
    for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
      if (typeof v === "number" && Number.isFinite(v) && v >= 0 && v <= 48) {
        out[k] = Math.round(v);
      }
    }
    return out;
  } catch {
    return {};
  }
}

export function saveStaffCaps(caps: Record<string, number>): void {
  const store = capStorage();
  if (!store) return;
  try {
    store.setItem(CAPS_KEY, JSON.stringify(caps));
  } catch {
    // Ignore quota / private-mode write failures; caps still live in memory for the session.
  }
}
