"use client";

import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { CitizenshipEntry, searchCitizenships } from "@/lib/buckets";
import { SiteHeader } from "@/components/SiteHeader";
import { track } from "@/lib/analytics";

// Local calendar dates (toISOString would shift by the UTC offset, so in the
// evening in Vancouver "today" became tomorrow). The guide covers a
// student's first 30 days, so someone who has already landed can enter
// their real arrival date up to 30 days back (docs/decisions.md item 26).
const ARRIVED_WINDOW_DAYS = 30;
function localDateString(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}
const EARLIEST_ARRIVAL = localDateString(new Date(Date.now() - ARRIVED_WINDOW_DAYS * 24 * 60 * 60 * 1000));

function IntakeForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const level = searchParams.get("level") === "undergraduate" ? "undergraduate" : "graduate";

  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<CitizenshipEntry | null>(null);
  const [arrivalDate, setArrivalDate] = useState("");
  const [isEstimate, setIsEstimate] = useState(false);
  const [showResults, setShowResults] = useState(false);
  const [missing, setMissing] = useState<string[]>([]);

  // Only ~20 supported countries, so the full alphabetical list shows as
  // soon as the field is focused — people can see whether theirs is there
  // without guessing what to type.
  const results = useMemo(() => searchCitizenships(query), [query]);

  // Read via refs (not state) inside the unmount cleanup below, so the
  // effect only needs to run once and doesn't re-fire on every keystroke.
  // Refs are synced after render via their own effects, never written
  // during render itself.
  const submittedRef = useRef(false);
  const selectedRef = useRef(selected);
  const arrivalDateRef = useRef(arrivalDate);

  useEffect(() => {
    selectedRef.current = selected;
  }, [selected]);

  useEffect(() => {
    arrivalDateRef.current = arrivalDate;
  }, [arrivalDate]);

  useEffect(() => {
    return () => {
      if (submittedRef.current) return;
      const field = !selectedRef.current ? "citizenship" : !arrivalDateRef.current ? "arrival_date" : null;
      if (field) track("intake_field_abandon", { field });
    };
  }, []);

  // The button is always enabled and says what's missing instead: a greyed-out
  // button read as "nothing to press here" to one dry-run participant.
  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!selected || !arrivalDate) {
      const gaps = [!selected && "your citizenship", !arrivalDate && "your arrival date"].filter(Boolean) as string[];
      setMissing(gaps);
      document.getElementById(!selected ? "citizenship" : "arrival")?.focus();
      return;
    }
    submittedRef.current = true;
    const params = new URLSearchParams({
      c: selected.code,
      d: arrivalDate,
      l: level === "undergraduate" ? "undergrad" : "grad",
    });
    if (isEstimate) params.set("e", "1");
    router.push(`/guide?${params.toString()}`);
  }

  return (
    <div className="min-h-screen bg-white dark:bg-black">
      <main className="mx-auto flex max-w-2xl flex-col gap-8 px-4 py-12 sm:px-8">
        <SiteHeader>
          <Link href="/" className="font-medium text-zinc-700 underline underline-offset-2 dark:text-zinc-300">
            &larr; Back
          </Link>
        </SiteHeader>
        <header className="flex flex-col gap-2">
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">
            A couple of quick questions
          </h1>
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            We use this to work out your study permit and immigration timeline
            and to personalise your checklist. Nothing here is shared beyond
            that.
          </p>
        </header>

        <form onSubmit={handleSubmit} className="flex flex-col gap-6">
          <div className="flex flex-col gap-2">
            <label htmlFor="citizenship" className="text-sm font-medium text-zinc-800 dark:text-zinc-200">
              What&apos;s your citizenship?
            </label>
            <div
              className="relative"
              onBlur={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setShowResults(false);
              }}
              onKeyDown={(e) => {
                if (e.key === "Escape") setShowResults(false);
              }}
            >
              <input
                id="citizenship"
                type="text"
                autoComplete="off"
                value={selected ? selected.label : query}
                onChange={(e) => {
                  setSelected(null);
                  setQuery(e.target.value);
                  setShowResults(true);
                }}
                onFocus={() => setShowResults(true)}
                onClick={() => setShowResults(true)}
                placeholder="Start typing a country..."
                className="w-full rounded-lg border border-zinc-300 px-3 py-2.5 text-sm text-zinc-900 outline-none focus:border-brand-hover focus-visible:ring-2 focus-visible:ring-brand-hover focus-visible:ring-offset-2 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
              />
              {showResults && !selected && (
                <ul className="absolute z-10 mt-1 max-h-56 w-full overflow-auto rounded-lg border border-zinc-200 bg-white shadow-lg dark:border-zinc-800 dark:bg-zinc-950">
                  {results.length === 0 && (
                    <li className="px-3 py-2 text-sm text-zinc-500 dark:text-zinc-400">
                      No matches — we&apos;ll use general guidance instead.
                    </li>
                  )}
                  {results.map((entry) => (
                    <li key={entry.code}>
                      <button
                        type="button"
                        // Keep focus in the input on click so the wrapper's
                        // onBlur doesn't close the list before the click
                        // lands (Safari doesn't focus buttons on click).
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => {
                          setSelected(entry);
                          setQuery("");
                          setShowResults(false);
                          setMissing((prev) => prev.filter((m) => m !== "your citizenship"));
                        }}
                        className="block w-full px-3 py-2 text-left text-sm text-zinc-800 hover:bg-zinc-50 dark:text-zinc-200 dark:hover:bg-zinc-900"
                      >
                        {entry.label}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            {!selected && query.trim().length === 0 && (
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Don&apos;t see your country? Pick the closest match — we&apos;ll flag anything that might not fully apply.
              </p>
            )}
          </div>

          <div className="flex flex-col gap-2">
            <label htmlFor="arrival" className="text-sm font-medium text-zinc-800 dark:text-zinc-200">
              When do you land in Vancouver?
            </label>
            <p id="arrival-hint" className="text-xs text-zinc-500 dark:text-zinc-400">
              Already here? Use the date you landed (up to {ARRIVED_WINDOW_DAYS} days ago).
            </p>
            <input
              id="arrival"
              type="date"
              min={EARLIEST_ARRIVAL}
              aria-describedby="arrival-hint"
              value={arrivalDate}
              onChange={(e) => {
                setArrivalDate(e.target.value);
                if (e.target.value) setMissing((prev) => prev.filter((m) => m !== "your arrival date"));
              }}
              className="w-full rounded-lg border border-zinc-300 px-3 py-2.5 text-sm text-zinc-900 outline-none focus:border-brand-hover focus-visible:ring-2 focus-visible:ring-brand-hover focus-visible:ring-offset-2 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
            />
            <label className="mt-1 flex items-center gap-2 text-sm text-zinc-700 dark:text-zinc-300">
              <input
                type="checkbox"
                checked={isEstimate}
                onChange={(e) => setIsEstimate(e.target.checked)}
                className="h-4 w-4 rounded border-zinc-300 text-brand-hover focus:ring-brand-hover dark:border-zinc-700"
              />
              I haven&apos;t booked my flight yet — this is my best guess
            </label>
          </div>

          <div className="flex flex-col gap-2">
            <button
              type="submit"
              aria-describedby={missing.length > 0 ? "intake-missing" : undefined}
              className="rounded-xl border border-brand bg-brand px-6 py-3 text-base font-semibold text-brand-foreground transition hover:bg-brand-hover hover:border-brand-hover"
            >
              Build my checklist &rarr;
            </button>
            {missing.length > 0 && (
              <p id="intake-missing" role="alert" className="text-sm text-red-700 dark:text-red-400">
                Add {missing.join(" and ")} to build your checklist.
              </p>
            )}
          </div>
        </form>
      </main>
    </div>
  );
}

export default function IntakePage() {
  return (
    <Suspense fallback={null}>
      <IntakeForm />
    </Suspense>
  );
}
