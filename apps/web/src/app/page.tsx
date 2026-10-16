"use client";

import { useEffect } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  BUILT_BY,
  CONTENT_LAST_CHECKED,
  HOUSING_LINKS,
  SCOPE_ITEMS,
  SOURCE_ORGANISATIONS,
} from "@/lib/content";
import { track } from "@/lib/analytics";
import { useHasSavedProfile } from "@/lib/profile";

export default function Landing() {
  const hasSavedProfile = useHasSavedProfile();

  useEffect(() => {
    track("landing_view", { referrer: document.referrer || null });
  }, []);

  return (
    <div className="min-h-screen bg-white dark:bg-black">
      <main className="mx-auto flex max-w-2xl flex-col gap-6 px-4 pb-12 pt-8 sm:gap-8 sm:px-8 sm:pt-12">
        <header className="flex flex-col gap-3 sm:gap-4">
          <Image
            src="/logo/una-wordmark.webp"
            alt="Una"
            width={100}
            height={31}
            priority
          />
          <h1 className="text-2xl font-semibold sm:text-3xl tracking-tight text-zinc-900 dark:text-zinc-50">
            Your personalised checklist for moving to UBC as an international
            student.
          </h1>
          <p className="text-base text-zinc-600 dark:text-zinc-400">
            Every key step before and after you arrive, each linked to its
            official source.
          </p>
        </header>

        {/* The level tap is the funnel start and the only action on this page,
            so it sits straight under the headline: before this, phones had to
            scroll 280–670px to reach it (docs/decisions.md item 25). The
            checklist box and housing note below are reading, not doing. */}
        {/* Returning visitors: no dry-run participant found their way back to
            their guide unprompted (docs/decisions.md item 26). A bare /guide
            restores the saved profile from this browser. */}
        {hasSavedProfile && (
          <Link
            href="/guide"
            className="flex items-center justify-between gap-3 rounded-xl border-2 border-brand px-5 py-4 text-base font-semibold text-zinc-900 transition hover:bg-brand/10 dark:text-zinc-50"
          >
            <span>
              Welcome back
              <span className="block text-sm font-normal text-zinc-600 dark:text-zinc-400">
                Pick up your checklist where you left off.
              </span>
            </span>
            <span className="shrink-0 text-brand-text dark:text-brand">Continue &rarr;</span>
          </Link>
        )}

        <section aria-label="Choose your program level" className="flex flex-col gap-3 pb-4">
          <h2 className="text-base font-medium text-zinc-800 dark:text-zinc-200">
            Which best describes you?
          </h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Link
              href="/intake?level=graduate"
              onClick={() => track("level_selected", { level: "graduate" })}
              className="rounded-xl border border-brand bg-brand px-6 py-5 text-center text-base font-semibold text-brand-foreground transition hover:bg-brand-hover hover:border-brand-hover"
            >
              Graduate student
            </Link>
            <Link
              href="/intake?level=undergraduate"
              onClick={() => track("level_selected", { level: "undergraduate" })}
              className="rounded-xl border border-zinc-300 px-6 py-5 text-center text-base font-semibold text-zinc-900 transition hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-100 dark:hover:bg-zinc-900"
            >
              Undergraduate student
            </Link>
          </div>
          {/* One participant thought he'd have to upload documents. */}
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            Two quick questions &middot; no account &middot; nothing to upload
          </p>
        </section>

        <section
          aria-label="What this covers"
          className="rounded-xl border border-zinc-200 p-5 dark:border-zinc-800"
        >
          <h2 className="text-sm font-medium text-zinc-500 dark:text-zinc-400">
            What&apos;s in your checklist
          </h2>
          <ul className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
            {SCOPE_ITEMS.map((item) => (
              <li
                key={item}
                className="flex items-start gap-2 text-sm text-zinc-800 dark:text-zinc-200"
              >
                <span aria-hidden className="mt-1 text-brand-hover dark:text-brand">
                  •
                </span>
                {item}
              </li>
            ))}
          </ul>
        </section>

        <section
          aria-label="Housing"
          className="rounded-xl border border-amber-200 bg-amber-50 p-5 dark:border-amber-900 dark:bg-amber-950/30"
        >
          <h2 className="text-sm font-medium text-amber-900 dark:text-amber-200">
            Looking for housing?
          </h2>
          <p className="mt-1 text-sm text-amber-900/80 dark:text-amber-200/80">
            Una doesn&apos;t cover housing yet. It&apos;s one of the hardest
            parts of the move, so start with UBC&apos;s own housing pages:
          </p>
          <ul className="mt-3 flex flex-col gap-1">
            {HOUSING_LINKS.map((link) => (
              <li key={link.url}>
                <a
                  href={link.url}
                  target="_blank"
                  rel="noreferrer"
                  className="text-sm font-medium text-amber-900 underline underline-offset-2 dark:text-amber-200"
                >
                  {link.label}
                </a>
              </li>
            ))}
          </ul>
        </section>

        <footer className="flex flex-col gap-2 border-t border-zinc-200 pt-4 text-xs text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
          <p className="text-sm text-zinc-700 dark:text-zinc-300">{BUILT_BY}</p>
          <p>
            Sources: {SOURCE_ORGANISATIONS.join(", ")} — last checked{" "}
            {CONTENT_LAST_CHECKED}.
          </p>
          <p>
            This is general information, not immigration or financial advice,
            and is not a guarantee of any outcome including permit approval.
          </p>
        </footer>
      </main>
    </div>
  );
}
