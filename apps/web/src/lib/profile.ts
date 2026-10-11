import { useSyncExternalStore } from "react";

// Client profile persistence for the "URL params -> localStorage -> fresh
// start" resolution order (CLAUDE.md's architectural constraint). Stores
// the raw URL query values rather than a parsed shape, since restoring is
// then just re-building the same querystring the URL parsing already
// understands, with nothing new to keep in sync.

const PROFILE_KEY = "una:profile";

export interface StoredProfile {
  c: string;
  d: string;
  l: string;
  e?: string;
}

export function saveProfile(profile: StoredProfile): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
  } catch {
    // localStorage may be unavailable (private mode, quota, disabled) —
    // the current visit still works, it just won't be restorable later.
  }
}

export function loadProfile(): StoredProfile | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(PROFILE_KEY);
    return raw ? (JSON.parse(raw) as StoredProfile) : null;
  } catch {
    return null;
  }
}

// Read-only hook for screens that only need to know whether a saved
// profile exists (the landing page's "Continue your checklist"). Reads
// through useSyncExternalStore, like progress.ts, so there's no
// setState-in-effect and no hydration mismatch: the server snapshot is
// null and the browser value arrives on hydration.
function subscribeToProfile(onChange: () => void): () => void {
  window.addEventListener("storage", onChange);
  return () => window.removeEventListener("storage", onChange);
}

function readRawProfile(): string | null {
  try {
    return window.localStorage.getItem(PROFILE_KEY);
  } catch {
    return null;
  }
}

export function useHasSavedProfile(): boolean {
  const raw = useSyncExternalStore(subscribeToProfile, readRawProfile, () => null);
  if (!raw) return false;
  try {
    const parsed = JSON.parse(raw) as Partial<StoredProfile>;
    return Boolean(parsed.c && parsed.d);
  } catch {
    return false;
  }
}
