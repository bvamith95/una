"use client";

import { FormEvent, ReactNode, Suspense, useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { countryLabel, resolveBucket, signatureString } from "@/lib/buckets";
import {
  Guide,
  PHASES,
  ProgramLevel,
  Step,
  StepState,
  cacheKey,
  daysBetween,
  effectiveState,
  formatRelativeDate,
  loadGuideForSignature,
  phaseForOffset,
  resolveStepDate,
  loadUnmappedGuide,
  UNMAPPED_SIGNATURE,
} from "@/lib/guide";
import { StepStatus, useAllStepStatuses, useStepStatus } from "@/lib/progress";
import { computeProfileHash, getSessionId, track } from "@/lib/analytics";
import { loadProfile, saveProfile } from "@/lib/profile";
import { recordVisit } from "@/lib/visits";
import { hasOptedIn, markOptedIn } from "@/lib/reminders";
import { buildIcs, downloadIcs } from "@/lib/calendar";
import { SiteHeader } from "@/components/SiteHeader";
import { BUILT_BY } from "@/lib/content";

// Beyond this many days after arrival, the guide is past its stated
// coverage window (docs/prd.md: "roughly six weeks after arrival").
const WELL_PAST_WINDOW_DAYS = 42;

// Bundles what feedback_submitted needs (docs/prd.md's "Feedback payload")
// so it doesn't have to be threaded as three separate props through
// Timeline -> ReviewStrip -> StepCard and Timeline -> FloatingRatingButton.
interface FeedbackContext {
  profileHash: string | null;
  contentVersion: number;
  guideLoadedAt: number;
}

function secondsSinceGeneration(ctx: FeedbackContext): number {
  return Math.round((Date.now() - ctx.guideLoadedAt) / 1000);
}

function parseLevel(raw: string | null): ProgramLevel {
  return raw === "undergrad" || raw === "undergraduate" ? "undergraduate" : "graduate";
}

function parseArrivalDate(raw: string | null): Date | null {
  if (!raw) return null;
  const date = new Date(`${raw}T00:00:00`);
  return Number.isNaN(date.getTime()) ? null : date;
}

function formatDate(date: Date): string {
  return date.toLocaleDateString("en-CA", { weekday: "short", month: "short", day: "numeric" });
}

// YYYY-MM-DD in local time, matching the shape parseArrivalDate reads back
// (`${raw}T00:00:00`) -- toISOString() would shift by the runtime's UTC
// offset instead of round-tripping the same calendar date.
function toDateParam(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function ResolvingSkeleton() {
  return (
    <div className="flex flex-col gap-4" role="status" aria-label="Building your checklist">
      {[0, 1, 2].map((i) => (
        <div
          key={i}
          className="motion-safe:animate-pulse rounded-xl border border-zinc-200 p-4 dark:border-zinc-800"
        >
          <div className="h-3 w-24 rounded bg-zinc-200 dark:bg-zinc-800" />
          <div className="mt-3 h-4 w-3/4 rounded bg-zinc-200 dark:bg-zinc-800" />
          <div className="mt-2 h-3 w-1/2 rounded bg-zinc-200 dark:bg-zinc-800" />
        </div>
      ))}
    </div>
  );
}

// SAA-43's remaining scope: thumbs-down reason chips (multi-select, docs/prd.md's
// "Feedback payload" reason[]). Values are the analytics-facing slugs, labels are
// the displayed chip text. "housing" exists because the PRD's own risk table
// calls out tracking housing complaints through this exact mechanism.
const FEEDBACK_REASONS = [
  { value: "inaccurate", label: "Inaccurate or outdated" },
  { value: "confusing", label: "Confusing or hard to follow" },
  { value: "missing_info", label: "Missing information I needed" },
  { value: "not_relevant", label: "Not relevant to my situation" },
  { value: "housing", label: "Wish this covered housing" },
  { value: "other", label: "Something else" },
] as const;

// Shared by the per-step and overall thumbs-down flows. Submission is
// deferred until this is filled out (or explicitly skipped), so every
// negative feedback_submitted event carries at least an attempted reason.
function ReasonChipPicker({ onSubmit }: { onSubmit: (reasons: string[], text: string) => void }) {
  const [selected, setSelected] = useState<string[]>([]);
  const [text, setText] = useState("");

  function toggle(value: string) {
    setSelected((prev) => (prev.includes(value) ? prev.filter((v) => v !== value) : [...prev, value]));
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-1.5">
        {FEEDBACK_REASONS.map((reason) => (
          <button
            key={reason.value}
            type="button"
            aria-pressed={selected.includes(reason.value)}
            onClick={() => toggle(reason.value)}
            className={`rounded-full border px-2 py-1 text-xs transition ${
              selected.includes(reason.value)
                ? "border-brand bg-brand text-brand-foreground"
                : "border-zinc-300 text-zinc-600 hover:border-zinc-400 dark:border-zinc-700 dark:text-zinc-400"
            }`}
          >
            {/* Selected state doesn't rely on the fill color alone (WCAG
                1.4.1) -- a checkmark mirrors how the step status buttons pair
                their own states with a glyph, not just color. */}
            {selected.includes(reason.value) && "✓ "}
            {reason.label}
          </button>
        ))}
      </div>
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="Anything else? (optional)"
        rows={2}
        className="w-full resize-none rounded-lg border border-zinc-300 bg-white p-2 text-xs text-zinc-800 placeholder:text-zinc-600 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:placeholder:text-zinc-400"
      />
      <button
        type="button"
        onClick={() => onSubmit(selected, text.trim())}
        className="w-fit rounded-md bg-brand px-3 py-1 text-xs font-medium text-brand-foreground"
      >
        Submit
      </button>
    </div>
  );
}

// Sharing a generic invite to the app, not the sender's own filled-in guide
// URL: the guide URL carries the sharer's own citizenship/date/level, which
// is very unlikely to also be correct for whoever they send it to (unlike
// the profile-in-URL handoff CLAUDE.md describes for a student's own
// desktop<->mobile use), and a mismatched profile risks a recipient landing
// on a guide that doesn't fit them.
function buildWhatsAppShareUrl(): string {
  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const message = `I've been using Una to keep track of everything for moving to UBC as an international student — study permit, SIN, MSP, all in one place with real sources. Worth a look: ${origin}`;
  return `https://wa.me/?text=${encodeURIComponent(message)}`;
}

function SourceBlock({ step, stale }: { step: Step; stale: boolean }) {
  // Some published steps cite the same page twice (two retrieved chunks
  // from one page); show each page once.
  const sources = step.sources.filter((source, i, all) => all.findIndex((s) => s.url === source.url) === i);
  if (sources.length === 0) return null;
  return (
    <div
      className={`mt-1 flex flex-col gap-1 rounded-lg text-xs ${
        stale
          ? "bg-amber-50 p-2 text-amber-900 dark:bg-amber-950/30 dark:text-amber-200"
          : "text-zinc-600 dark:text-zinc-400"
      }`}
    >
      {sources.map((source) => (
        <a
          key={source.url}
          href={source.url}
          target="_blank"
          rel="noreferrer"
          className="underline underline-offset-2 hover:no-underline"
        >
          {source.organisation} — {source.title}
          {source.last_verified ? ` (checked ${source.last_verified})` : ""}
        </a>
      ))}
    </div>
  );
}

// Dates are Una's suggested targets (arrival date + a fixed offset), not
// official deadlines -- "Aim to do by" makes clear the date is when to be
// finished, not when to start, without claiming IRCC set it
// (docs/decisions.md item 23).
function StepDate({ date, isEstimated }: { date: Date; isEstimated: boolean }) {
  return (
    <>
      Aim to do by {formatDate(date)} &middot; {formatRelativeDate(date)}
      {isEstimated && <EstimateTag />}
    </>
  );
}

function EstimateTag() {
  return (
    <span className="w-fit rounded-full bg-zinc-100 px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide text-zinc-600 dark:bg-zinc-900 dark:text-zinc-400">
      Estimated
    </span>
  );
}

// Anchor for the Next up card's "See details" jump; tabIndex -1 so focus can
// land here programmatically without adding a tab stop.
function stepAnchorId(stepId: string): string {
  return `step-${stepId}`;
}

function MinimalStepCard({ step, date, isEstimated }: { step: Step; date: Date; isEstimated: boolean }) {
  return (
    <li
      id={stepAnchorId(step.id)}
      tabIndex={-1}
      className="scroll-mt-6 rounded-xl border border-zinc-200 p-4 focus-visible:outline-2 focus-visible:outline-brand-hover dark:border-zinc-800"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <span className="flex flex-wrap items-center gap-1.5 text-xs font-medium text-zinc-500 dark:text-zinc-400">
            <StepDate date={date} isEstimated={isEstimated} />
          </span>
          <h3 className="text-base font-semibold text-zinc-900 dark:text-zinc-50">{step.title}</h3>
        </div>
        <span className="shrink-0 rounded-full bg-zinc-100 px-2 py-1 text-xs font-medium text-zinc-600 dark:bg-zinc-900 dark:text-zinc-400">
          Source pending
        </span>
      </div>
      <p className="mt-2 text-sm text-zinc-500 dark:text-zinc-400">
        We don&apos;t have a source we&apos;re confident enough in yet for the details here.
      </p>
      <a
        href={step.where.url || undefined}
        target="_blank"
        rel="noreferrer"
        onClick={() => track("outbound_click", { step_id: step.id, host: step.where.host })}
        className="mt-3 inline-block text-sm font-medium text-brand-text underline underline-offset-2 dark:text-brand"
      >
        {step.where.label} &rarr;
      </a>
    </li>
  );
}

function formatVerifiedDate(isoDate: string): string {
  return new Date(`${isoDate}T00:00:00`).toLocaleDateString("en-CA", { month: "short", day: "numeric", year: "numeric" });
}

// Immigration requirements and document rules change, so IRCC-sourced
// steps show when the source was last checked up front, not only in the
// small source links, plus a fixed (non-generated) reminder to check the
// official page before submitting. Keyed on organisation, the same way
// effectiveState picks the 30-day immigration recheck window.
function ImmigrationVerifiedNote({ step }: { step: Step }) {
  const primary = step.sources[0];
  if (primary?.organisation !== "IRCC" || !primary.last_verified) return null;
  return (
    <p className="rounded-lg bg-zinc-50 px-3 py-2 text-xs text-zinc-700 dark:bg-zinc-900 dark:text-zinc-300">
      <span className="font-semibold text-zinc-900 dark:text-zinc-100">
        Last verified {formatVerifiedDate(primary.last_verified)} on IRCC.
      </span>{" "}
      Requirements and document rules can change — check IRCC&apos;s latest before you submit anything.
    </p>
  );
}

// Done / doesn't-apply as two labelled buttons instead of one three-state
// checkbox: in the dry run (docs/decisions.md item 26) none of five
// participants found the 24px checkbox on their own, and cycling through
// an unlabelled third state was its own puzzle. Separate components so a
// card can put them on different rows.
interface StatusButtonProps {
  status: StepStatus;
  onChange: (next: StepStatus) => void;
  describedBy: string;
}

function MarkDoneButton({ status, onChange, describedBy }: StatusButtonProps) {
  const isDone = status === "done";
  return (
    <button
      type="button"
      aria-pressed={isDone}
      aria-describedby={describedBy}
      onClick={() => onChange(isDone ? "not_done" : "done")}
      className={`inline-flex min-h-10 items-center gap-2 rounded-lg border px-2.5 text-sm font-semibold transition ${
        isDone
          ? "border-brand bg-brand text-brand-foreground hover:bg-brand-hover"
          : "border-zinc-400 bg-white text-zinc-900 hover:border-zinc-700 dark:border-zinc-600 dark:bg-zinc-950 dark:text-zinc-50"
      }`}
    >
      <span
        aria-hidden
        className={`flex h-4 w-4 items-center justify-center rounded border text-[11px] leading-none ${
          isDone ? "border-brand-foreground" : "border-zinc-500"
        }`}
      >
        {isDone ? "✓" : ""}
      </span>
      {isDone ? "Done" : "Mark done"}
    </button>
  );
}

function NotApplicableButton({ status, onChange, describedBy }: StatusButtonProps) {
  const isNotApplicable = status === "not_applicable";
  return (
    <button
      type="button"
      aria-pressed={isNotApplicable}
      aria-describedby={describedBy}
      onClick={() => onChange(isNotApplicable ? "not_done" : "not_applicable")}
      className="min-h-10 rounded-lg px-1 text-sm text-zinc-600 underline underline-offset-2 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
    >
      {isNotApplicable ? "Doesn't apply · Undo" : "Doesn't apply to me"}
    </button>
  );
}

// The official page as a real button, not a small underlined link: the
// dry run's participants read the small links as unimportant, and one
// couldn't tell links, buttons and navigation apart.
function OfficialLinkButton({ step }: { step: Step }) {
  if (!step.where.url) return null;
  return (
    <a
      href={step.where.url}
      target="_blank"
      rel="noreferrer"
      onClick={() => track("outbound_click", { step_id: step.id, host: step.where.host })}
      className="inline-flex min-h-10 items-center gap-1 rounded-lg border border-brand-text px-2.5 text-sm font-semibold text-brand-text hover:bg-brand/10 dark:border-brand dark:text-brand"
    >
      Official page
      <span aria-hidden>↗</span>
      <span className="sr-only"> on {step.where.host} (opens in a new tab)</span>
    </a>
  );
}

// Who says so, up front on every step: one participant trusted Una
// precisely because the links went to Government of Canada pages, another
// never noticed the sources at all because they sat at the bottom.
function SourceLine({ step }: { step: Step }) {
  const primary = step.sources[0];
  if (!primary) return null;
  return (
    <p className="text-xs text-zinc-600 dark:text-zinc-400">
      <span aria-hidden className="text-brand-text dark:text-brand">✓ </span>
      Official source: <span className="font-medium text-zinc-800 dark:text-zinc-200">{primary.organisation}</span>
      {primary.last_verified && <> &middot; checked {formatVerifiedDate(primary.last_verified)}</>}
    </p>
  );
}

function StepNumber({ number, status }: { number: number; status: StepStatus }) {
  const style =
    status === "done"
      ? "bg-brand text-brand-foreground"
      : status === "not_applicable"
        ? "bg-zinc-100 text-zinc-500 dark:bg-zinc-900 dark:text-zinc-400"
        : "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900";
  return (
    <span
      aria-hidden
      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-base font-bold ${style}`}
    >
      {status === "done" ? "✓" : status === "not_applicable" ? "–" : number}
    </span>
  );
}

// Compact by default (docs/decisions.md item 26): every dry-run participant
// said the guide showed too much at once, so a step shows only its number,
// date, title, source and the two actions; the explanation, document list,
// cost, sources and feedback sit behind "Details".
function StepCard({
  arrivalDate,
  step,
  number,
  isEstimated,
  feedbackContext,
  profileKey,
  isDetailsOpen,
  onToggleDetails,
}: {
  arrivalDate: Date;
  step: Step;
  number: number;
  isEstimated: boolean;
  feedbackContext: FeedbackContext;
  profileKey: string;
  isDetailsOpen: boolean;
  onToggleDetails: () => void;
}) {
  const date = resolveStepDate(arrivalDate, step);
  const state: StepState = effectiveState(step);
  const [status, setStatus] = useStepStatus(profileKey, step.id);
  const [thumbsPhase, setThumbsPhase] = useState<"idle" | "reasons" | "done">("idle");

  if (state === "no_source") {
    return <MinimalStepCard step={step} date={date} isEstimated={isEstimated} />;
  }

  const isStale = state === "stale";
  const isNotSpecific = state === "not_specific";
  const titleId = `${stepAnchorId(step.id)}-title`;
  const detailsId = `${stepAnchorId(step.id)}-details`;

  function changeStatus(next: StepStatus) {
    setStatus(next);
    track("step_checked", { step_id: step.id, status: next });
  }

  return (
    <li
      id={stepAnchorId(step.id)}
      tabIndex={-1}
      className={`scroll-mt-6 rounded-xl border p-3 shadow-sm sm:p-4 focus-visible:outline-2 focus-visible:outline-brand-hover print:break-inside-avoid print:shadow-none ${
        isStale ? "border-amber-300 dark:border-amber-800" : "border-zinc-200 dark:border-zinc-800"
      }`}
    >
      {isStale && (
        <div className="mb-3 rounded-lg bg-amber-50 px-3 py-2 text-xs font-medium text-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
          Stale — this source hasn&apos;t been rechecked recently. The step is still shown, but double-check the
          official page.
        </div>
      )}

      <div className="flex items-start gap-3">
        <StepNumber number={number} status={status} />
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-1.5 text-xs font-medium text-zinc-600 dark:text-zinc-400">
            <StepDate date={date} isEstimated={isEstimated} />
          </p>
          <h3
            id={titleId}
            className={`mt-0.5 text-base font-semibold ${
              status === "done"
                ? "text-zinc-600 line-through dark:text-zinc-400"
                : status === "not_applicable"
                  ? "text-zinc-500 dark:text-zinc-400"
                  : "text-zinc-900 dark:text-zinc-50"
            }`}
          >
            <span className="sr-only">Step {number}: </span>
            {step.title}
          </h3>
          <div className="mt-1">
            <SourceLine step={step} />
          </div>
          {isNotSpecific && (
            <span className="mt-1 inline-block w-fit rounded-full bg-zinc-100 px-2 py-0.5 text-xs text-zinc-600 dark:bg-zinc-900 dark:text-zinc-400">
              Not specific to your country or program — general guidance
            </span>
          )}
          <p className="mt-1 hidden break-all text-xs text-zinc-600 print:block">{step.where.url}</p>
        </div>
      </div>

      {/* Actions span the card's full width so they fit on two rows even on
          a 320px phone: primary actions first, the quieter ones below. */}
      <div className="mt-3 flex flex-wrap items-center gap-2 print:hidden">
        <MarkDoneButton status={status} describedBy={titleId} onChange={changeStatus} />
        <OfficialLinkButton step={step} />
      </div>
      <div className="mt-1 flex flex-wrap items-center gap-x-3 print:hidden">
        <button
          type="button"
          aria-expanded={isDetailsOpen}
          aria-controls={detailsId}
          aria-describedby={titleId}
          onClick={() => {
            if (!isDetailsOpen) track("step_expanded", { step_id: step.id, state });
            onToggleDetails();
          }}
          className="inline-flex min-h-10 items-center gap-1 rounded-lg pr-1 text-sm font-medium text-zinc-700 hover:text-zinc-950 dark:text-zinc-300 dark:hover:text-zinc-50"
        >
          {isDetailsOpen ? "Hide details" : "Details"}
          <ChevronIcon open={isDetailsOpen} />
        </button>
        <NotApplicableButton status={status} describedBy={titleId} onChange={changeStatus} />
      </div>

      <div id={detailsId} hidden={!isDetailsOpen} className="mt-3 border-t border-zinc-100 pt-3 dark:border-zinc-900 print:hidden">
        {!isStale && <ImmigrationVerifiedNote step={step} />}

        <p className="mt-2 text-sm text-zinc-700 dark:text-zinc-300">{step.why}</p>

        {step.prerequisites.length > 0 && (
          <div className="mt-3">
            <h4 className="text-xs font-medium text-zinc-600 dark:text-zinc-400">What you need</h4>
            <ul className="mt-1 flex list-disc flex-col gap-0.5 pl-4 text-xs text-zinc-700 dark:text-zinc-300">
              {step.prerequisites.map((item, i) => (
                <li key={i}>{item}</li>
              ))}
            </ul>
          </div>
        )}

        <dl className="mt-3 flex flex-wrap gap-x-6 gap-y-1 text-xs text-zinc-600 dark:text-zinc-400">
          {step.cost && (
            <div>
              <dt className="inline font-medium">Cost: </dt>
              <dd className="inline">{step.cost}</dd>
            </div>
          )}
          {step.time_estimate && (
            <div>
              <dt className="inline font-medium">Takes: </dt>
              <dd className="inline">{step.time_estimate}</dd>
            </div>
          )}
        </dl>

        {step.office && (
          <p className="mt-2 text-xs text-zinc-600 dark:text-zinc-400">
            <span className="font-medium">Who handles this: </span>
            {step.office.name}
            {step.office.note ? ` — ${step.office.note}` : ""}
          </p>
        )}

        <h4 className="mt-3 text-xs font-medium text-zinc-600 dark:text-zinc-400">Sources</h4>
        <SourceBlock step={step} stale={isStale} />

        {step.applies_to_rules.length > 0 && (
          <p className="mt-2 text-xs text-zinc-600 dark:text-zinc-400">
            <span className="font-medium">Why this is in your guide: </span>
            {step.applies_to_rules[0]}
          </p>
        )}

        <div className="mt-3 border-t border-zinc-100 pt-3 dark:border-zinc-900">
          {thumbsPhase === "done" ? (
            <span className="text-xs text-zinc-500 dark:text-zinc-400">Thanks for letting us know.</span>
          ) : thumbsPhase === "reasons" ? (
            <ReasonChipPicker
              onSubmit={(reasons, text) => {
                setThumbsPhase("done");
                track("feedback_submitted", {
                  scope: "step",
                  value: "down",
                  reason: reasons,
                  text: text || undefined,
                  step_id: step.id,
                  profile_hash: feedbackContext.profileHash,
                  content_version: feedbackContext.contentVersion,
                  seconds_since_generation: secondsSinceGeneration(feedbackContext),
                });
              }}
            />
          ) : (
            <div className="flex items-center gap-2">
              <span className="text-xs text-zinc-600 dark:text-zinc-400">Was this step helpful?</span>
              <button
                type="button"
                aria-label="Yes, this was helpful"
                onClick={() => {
                  setThumbsPhase("done");
                  track("feedback_submitted", {
                    scope: "step",
                    value: "up",
                    step_id: step.id,
                    profile_hash: feedbackContext.profileHash,
                    content_version: feedbackContext.contentVersion,
                    seconds_since_generation: secondsSinceGeneration(feedbackContext),
                  });
                }}
                className="rounded-md px-1.5 py-0.5 text-sm hover:bg-zinc-100 dark:hover:bg-zinc-900"
              >
                👍
              </button>
              <button
                type="button"
                aria-label="No, this was not helpful"
                onClick={() => setThumbsPhase("reasons")}
                className="rounded-md px-1.5 py-0.5 text-sm hover:bg-zinc-100 dark:hover:bg-zinc-900"
              >
                👎
              </button>
            </div>
          )}
        </div>
      </div>
    </li>
  );
}

// SAA-43: shown on first deep scroll or first checkbox tick, never on
// generation -- gating this on "all steps done" alone (the PRD's
// guide-level state) would mean most users, who never finish every step,
// never see it, biasing the helpful-rate metric toward only the most
// thorough users. `allDone` still gets its own congratulatory framing
// when it applies, since finishing everything really is worth noting.
//
// Floating action button rather than an inline banner (design decision
// 2026-09-25, docs/decisions.md): the trigger is "first deep scroll," so
// by definition the user has already scrolled past the top of the page
// by the time this fires -- a banner inserted there appears behind them,
// exactly where they won't see it. A `position: fixed` corner button is
// visible regardless of scroll position, on both mobile and desktop
// (mobile especially: it costs no permanent vertical space the way a
// sticky header would on an already-small screen, and a bottom corner
// sits in the natural one-handed thumb zone).
//
// If a future feature (reminder opt-in, share) also wants a floating
// corner affordance, coordinate placement with this one (e.g. stack
// vertically) rather than overlapping the same corner.
// "reasons" (thumbs down) and "share" (thumbs up) both follow the initial
// rating -- reason chips turn a complaint into a fix (docs/prd.md), and a
// WhatsApp-first share is the PRD's own bet on this cohort's actual
// word-of-mouth channel (their survey named WhatsApp over Reddit 4:2).
type RatingPhase = "rate" | "reasons" | "share" | "done";

function FloatingRatingButton({ allDone, feedbackContext }: { allDone: boolean; feedbackContext: FeedbackContext }) {
  const [open, setOpen] = useState(false);
  const [phase, setPhase] = useState<RatingPhase>("rate");
  const containerRef = useRef<HTMLDivElement>(null);

  // Escape or a tap anywhere outside closes the pop-up without rating
  // (pre-demo fix, docs/decisions.md item 28). Listeners only while open.
  useEffect(() => {
    if (!open) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    function onPointerDown(e: PointerEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("pointerdown", onPointerDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("pointerdown", onPointerDown);
    };
  }, [open]);

  return (
    <div ref={containerRef} className="fixed right-4 bottom-[calc(1rem+env(safe-area-inset-bottom))] z-50 flex flex-col items-end gap-2 print:hidden">
      {open && (
        <div
          role="dialog"
          aria-label="Rate this checklist"
          className="w-64 rounded-xl border border-brand bg-white p-4 text-sm text-zinc-800 shadow-lg dark:bg-zinc-950 dark:text-zinc-100"
        >
          <div className="flex items-start justify-between gap-2">
            <p className="font-semibold">
              {allDone
                ? "You've been through your whole checklist. Nice work."
                : "How's this checklist working for you so far?"}
            </p>
            {/* 44x44 tap area: the bare glyph was 11x18px, easy to miss
                with a finger, so the pop-up seemed not to close. */}
            <button
              type="button"
              aria-label="Close"
              onClick={() => setOpen(false)}
              className="-mt-3 -mr-3 flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-xl leading-none text-zinc-600 hover:bg-zinc-100 hover:text-zinc-800 dark:text-zinc-400 dark:hover:bg-zinc-900 dark:hover:text-zinc-200"
            >
              &times;
            </button>
          </div>
          <div className="mt-2">
            {phase === "done" ? (
              <span className="text-xs text-zinc-600 dark:text-zinc-400">Thanks!</span>
            ) : phase === "reasons" ? (
              <ReasonChipPicker
                onSubmit={(reasons, text) => {
                  setPhase("done");
                  track("feedback_submitted", {
                    scope: "overall",
                    value: "down",
                    reason: reasons,
                    text: text || undefined,
                    profile_hash: feedbackContext.profileHash,
                    content_version: feedbackContext.contentVersion,
                    seconds_since_generation: secondsSinceGeneration(feedbackContext),
                  });
                }}
              />
            ) : phase === "share" ? (
              <div className="flex flex-col gap-2">
                <p className="text-xs text-zinc-600 dark:text-zinc-400">
                  Know someone else moving to UBC? Send them Una.
                </p>
                <div className="flex items-center gap-3">
                  <a
                    href={buildWhatsAppShareUrl()}
                    target="_blank"
                    rel="noreferrer"
                    onClick={() => track("share_initiated", { channel: "whatsapp" })}
                    className="rounded-md bg-brand px-3 py-1 text-xs font-medium text-brand-foreground"
                  >
                    Share on WhatsApp
                  </a>
                  <button
                    type="button"
                    onClick={() => setPhase("done")}
                    className="text-xs text-zinc-600 underline underline-offset-2 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200"
                  >
                    No thanks
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <span className="text-xs text-zinc-600 dark:text-zinc-400">Rate it overall</span>
                <button
                  type="button"
                  aria-label="Overall, this was helpful"
                  onClick={() => {
                    setPhase("share");
                    track("feedback_submitted", {
                      scope: "overall",
                      value: "up",
                      profile_hash: feedbackContext.profileHash,
                      content_version: feedbackContext.contentVersion,
                      seconds_since_generation: secondsSinceGeneration(feedbackContext),
                    });
                  }}
                  className="rounded-md px-1.5 py-0.5 text-sm hover:bg-zinc-100 dark:hover:bg-zinc-900"
                >
                  👍
                </button>
                <button
                  type="button"
                  aria-label="Overall, this was not helpful"
                  onClick={() => setPhase("reasons")}
                  className="rounded-md px-1.5 py-0.5 text-sm hover:bg-zinc-100 dark:hover:bg-zinc-900"
                >
                  👎
                </button>
              </div>
            )}
          </div>
        </div>
      )}
      <button
        type="button"
        aria-label={open ? "Close feedback" : "Rate this checklist"}
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="flex h-12 w-12 items-center justify-center rounded-full border border-brand bg-brand text-xl shadow-lg transition motion-safe:hover:scale-105"
      >
        {phase === "rate" ? "⭐" : "✓"}
      </button>
    </div>
  );
}

interface PhaseGroup {
  phase: (typeof PHASES)[number];
  steps: Step[];
  isPast: boolean;
  isResolved: boolean;
  doneCount: number;
  // Checkbox-bearing steps not marked "doesn't apply" -- a step that
  // doesn't apply to someone shouldn't count against their progress.
  trackableCount: number;
}

function phaseAnchorId(phaseKey: string): string {
  return `phase-${phaseKey}`;
}

function phaseButtonId(phaseKey: string): string {
  return `phase-${phaseKey}-button`;
}

function ChevronIcon({ open }: { open: boolean }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 20 20"
      fill="currentColor"
      className={`h-4 w-4 motion-safe:transition-transform ${open ? "rotate-180" : ""}`}
    >
      <path
        fillRule="evenodd"
        d="M5.23 7.21a.75.75 0 011.06.02L10 11.06l3.71-3.83a.75.75 0 111.08 1.04l-4.25 4.39a.75.75 0 01-1.08 0L5.21 8.27a.75.75 0 01.02-1.06z"
        clipRule="evenodd"
      />
    </svg>
  );
}

// One accordion for every phase (docs/prd.md: "Phase accordions, current
// phase open, others collapsed"). Replaces the old past-phases-only
// review strip, which looked different from the open phases and had no
// visible expand affordance at all. Uses the WAI-ARIA accordion pattern
// (heading > button[aria-expanded]) rather than <details>, so phase names
// stay real h2s for screen reader heading navigation, and so the journey
// stepper and Next up card can open a phase programmatically.
function PhaseAccordion({
  group,
  isCurrent,
  isOpen,
  onToggle,
  arrivalDate,
  isEstimated,
  feedbackContext,
  profileKey,
  stepNumbers,
  openDetails,
  onToggleDetails,
}: {
  group: PhaseGroup;
  isCurrent: boolean;
  isOpen: boolean;
  onToggle: () => void;
  arrivalDate: Date;
  isEstimated: boolean;
  feedbackContext: FeedbackContext;
  profileKey: string;
  stepNumbers: Record<string, number>;
  openDetails: Set<string>;
  onToggleDetails: (stepId: string) => void;
}) {
  const { phase, steps, isPast, doneCount, trackableCount } = group;
  const dates = steps.map((s) => resolveStepDate(arrivalDate, s));
  const earliest = formatDate(dates.reduce((a, b) => (a < b ? a : b)));
  const latest = formatDate(dates.reduce((a, b) => (a > b ? a : b)));
  const range = earliest === latest ? earliest : `${earliest} – ${latest}`;
  const buttonId = phaseButtonId(phase.key);
  const panelId = `phase-${phase.key}-panel`;
  const highlight = isCurrent && !isPast;

  return (
    <section
      id={phaseAnchorId(phase.key)}
      aria-labelledby={buttonId}
      className={`scroll-mt-6 rounded-xl border ${
        highlight ? "border-brand" : "border-zinc-200 dark:border-zinc-800"
      }`}
    >
      <h2>
        <button
          id={buttonId}
          type="button"
          aria-expanded={isOpen}
          aria-controls={panelId}
          onClick={onToggle}
          className="flex w-full items-center justify-between gap-3 rounded-xl px-4 py-3 text-left"
        >
          <span className="min-w-0">
            <span className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-semibold text-zinc-900 dark:text-zinc-50">{phase.label}</span>
              {highlight && (
                <span className="rounded-full bg-brand px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-brand-foreground">
                  Now
                </span>
              )}
              {isPast && (
                <span className="rounded-full bg-zinc-100 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-zinc-600 dark:bg-zinc-900 dark:text-zinc-400">
                  Past
                </span>
              )}
            </span>
            <span className="mt-0.5 block text-xs text-zinc-600 dark:text-zinc-400">
              {range} &middot; {steps.length} step{steps.length === 1 ? "" : "s"}
              {trackableCount > 0 && ` · ${doneCount} of ${trackableCount} done`}
            </span>
          </span>
          <span className="flex shrink-0 items-center gap-1 text-xs font-medium text-zinc-600 dark:text-zinc-400 print:hidden">
            {isOpen ? "Hide" : "Show"}
            <ChevronIcon open={isOpen} />
          </span>
        </button>
      </h2>
      <div id={panelId} hidden={!isOpen} data-print-show className="border-t border-zinc-100 px-2 py-3 sm:p-4 dark:border-zinc-900">
        <ul className="flex flex-col gap-3">
          {steps.map((step) => (
            <StepCard
              key={step.id}
              arrivalDate={arrivalDate}
              step={step}
              number={stepNumbers[step.id]}
              isEstimated={isEstimated}
              feedbackContext={feedbackContext}
              profileKey={profileKey}
              isDetailsOpen={openDetails.has(step.id)}
              onToggleDetails={() => onToggleDetails(step.id)}
            />
          ))}
        </ul>
      </div>
    </section>
  );
}

// Roadmap-style overview (team feedback 2026-09-26): one marker per phase,
// the connecting line filled up to where the student is by date, a
// checkmark on phases where every step is done or doesn't apply. Each
// marker opens and jumps to its phase.
function JourneyStepper({
  groups,
  currentIndex,
  doneCount,
  trackableCount,
  onSelect,
}: {
  groups: PhaseGroup[];
  currentIndex: number;
  doneCount: number;
  trackableCount: number;
  onSelect: (phaseKey: string) => void;
}) {
  const n = groups.length;
  const edge = `${50 / n}%`;
  const percentDone = trackableCount > 0 ? Math.round((doneCount / trackableCount) * 100) : 0;

  return (
    <nav aria-label="Your journey" className="rounded-xl border border-zinc-200 p-4 dark:border-zinc-800">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-50">Your journey</h2>
        {trackableCount > 0 && (
          <p className="text-xs text-zinc-600 dark:text-zinc-400">
            {doneCount} of {trackableCount} steps done
          </p>
        )}
      </div>
      {trackableCount > 0 && (
        <div aria-hidden className="mt-2 h-1.5 overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800">
          <div className="h-full rounded-full bg-brand" style={{ width: `${percentDone}%` }} />
        </div>
      )}
      <div className="relative mt-4">
        <div aria-hidden className="absolute top-[15px] h-0.5 bg-zinc-200 dark:bg-zinc-800" style={{ left: edge, right: edge }} />
        <div
          aria-hidden
          className="absolute top-[15px] h-0.5 bg-brand"
          style={{ left: edge, width: `${(currentIndex / n) * 100}%` }}
        />
        <ol className="relative grid" style={{ gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))` }}>
          {groups.map((group, i) => {
            const isCurrent = i === currentIndex;
            const circle = group.isResolved
              ? "border border-brand bg-brand text-brand-foreground"
              : isCurrent
                ? "border-2 border-brand bg-white text-zinc-900 dark:bg-zinc-950 dark:text-zinc-50"
                : "border border-zinc-500 bg-white text-zinc-600 dark:bg-zinc-950 dark:text-zinc-400";
            const srStatus = group.isResolved
              ? ", complete"
              : group.trackableCount > 0
                ? `, ${group.doneCount} of ${group.trackableCount} done`
                : "";
            return (
              <li key={group.phase.key}>
                <button
                  type="button"
                  onClick={() => onSelect(group.phase.key)}
                  aria-current={isCurrent ? "step" : undefined}
                  className="flex w-full flex-col items-center gap-1 rounded-lg px-0.5 pb-1 text-center"
                >
                  <span
                    aria-hidden
                    className={`flex h-8 w-8 items-center justify-center rounded-full text-xs font-bold ${circle} ${
                      isCurrent ? "ring-2 ring-brand ring-offset-2 ring-offset-white dark:ring-offset-black" : ""
                    }`}
                  >
                    {group.isResolved ? "✓" : i + 1}
                  </span>
                  <span className="text-[11px] font-medium leading-tight text-zinc-700 dark:text-zinc-300">
                    {group.phase.shortLabel}
                  </span>
                  {isCurrent && (
                    <span className="text-[10px] font-semibold uppercase tracking-wide text-brand-text dark:text-brand">
                      You are here
                    </span>
                  )}
                  <span className="sr-only">{srStatus}</span>
                </button>
              </li>
            );
          })}
        </ol>
      </div>
    </nav>
  );
}

// docs/prd.md: "A pinned next up card carrying the single most urgent
// undone step." Most urgent = earliest date among steps not yet done or
// marked "doesn't apply", overdue ones included -- an unticked step whose
// date has passed is exactly what most needs attention (and if it's
// actually done, ticking it here is the fix). Source-pending steps are
// excluded: they have no checkbox, so they could never be cleared from
// this card.
function NextUpCard({
  step,
  number,
  total,
  arrivalDate,
  isEstimated,
  profileKey,
  onSeeDetails,
}: {
  step: Step;
  number: number;
  total: number;
  arrivalDate: Date;
  isEstimated: boolean;
  profileKey: string;
  onSeeDetails: () => void;
}) {
  const [status, setStatus] = useStepStatus(profileKey, step.id);
  const date = resolveStepDate(arrivalDate, step);
  const isOverdue = daysBetween(date, new Date()) > 0;

  function mark(next: StepStatus) {
    setStatus(next);
    track("step_checked", { step_id: step.id, status: next });
  }

  return (
    <section aria-labelledby="next-up-heading" className="rounded-xl border-2 border-brand p-4 print:hidden">
      <div className="flex items-center justify-between gap-2">
        <h2
          id="next-up-heading"
          className="text-xs font-semibold uppercase tracking-wide text-brand-text dark:text-brand"
        >
          Next up &middot; step {number} of {total}
        </h2>
        {isOverdue && (
          <span className="rounded-full bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
            Overdue
          </span>
        )}
      </div>
      <div className="mt-2 flex items-start gap-3">
        <StepNumber number={number} status={status} />
        <div className="min-w-0 flex-1">
          <p id="next-up-title" className="text-base font-semibold text-zinc-900 dark:text-zinc-50">
            {step.title}
          </p>
          <p className="mt-1 flex flex-wrap items-center gap-1.5 text-xs font-medium text-zinc-600 dark:text-zinc-400">
            <StepDate date={date} isEstimated={isEstimated} />
          </p>
          <div className="mt-1">
            <SourceLine step={step} />
          </div>
          {isOverdue && (
            <p className="mt-2 text-xs text-zinc-600 dark:text-zinc-400">Already done this? Mark it done.</p>
          )}
        </div>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <MarkDoneButton status={status} describedBy="next-up-title" onChange={mark} />
        <OfficialLinkButton step={step} />
      </div>
      <div className="mt-1 flex flex-wrap items-center gap-x-3">
        <button
          type="button"
          onClick={onSeeDetails}
          className="inline-flex min-h-10 items-center rounded-lg pr-1 text-sm font-medium text-zinc-700 hover:text-zinc-950 dark:text-zinc-300 dark:hover:text-zinc-50"
        >
          See details
        </button>
        <NotApplicableButton status={status} describedBy="next-up-title" onChange={mark} />
      </div>
    </section>
  );
}

interface DatedStep {
  step: Step;
  date: Date;
}

// IRCC's own checker (the old ircc.canada.ca/english/visit/visas.asp address
// redirects here); page title "Check if you need a visa or eTA to travel to
// Canada", verified 2026-10-16.
const IRCC_VISA_CHECK_URL =
  "https://www.canada.ca/en/immigration-refugees-citizenship/services/visit-canada/check-visa-eta.html";

// Brand-coloured focus ring: the browser default can disappear against the
// reminders card's dark background.
const CTA_FOCUS = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand";

function CalendarIcon() {
  return (
    <svg aria-hidden viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} className="h-5 w-5">
      <rect x="3" y="5" width="18" height="16" rx="2" />
      <path strokeLinecap="round" d="M3 10h18M8 3v4M16 3v4" />
    </svg>
  );
}

function MailIcon() {
  return (
    <svg aria-hidden viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} className="h-5 w-5">
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <path strokeLinecap="round" strokeLinejoin="round" d="m4 7 8 6 8-6" />
    </svg>
  );
}

function BellIcon() {
  return (
    <svg aria-hidden viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} className="h-4 w-4">
      <path strokeLinecap="round" strokeLinejoin="round" d="M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9M10.3 21a1.94 1.94 0 0 0 3.4 0" />
    </svg>
  );
}

function PrinterIcon() {
  return (
    <svg aria-hidden viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} className="h-4 w-4">
      <path strokeLinecap="round" strokeLinejoin="round" d="M6 9V3h12v6M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2M6 14h12v7H6z" />
    </svg>
  );
}

const TOOLBAR_BUTTON =
  "inline-flex min-h-10 items-center gap-2 rounded-lg border border-zinc-300 bg-white px-3 text-sm font-medium text-zinc-800 hover:border-zinc-500 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100";

// One of the two equal-weight options in the reminders card.
function CtaTile({
  icon,
  title,
  description,
  children,
}: {
  icon: ReactNode;
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-4 rounded-xl border border-zinc-700 bg-zinc-800 p-4">
      <div className="flex items-start gap-3">
        <span
          aria-hidden
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand text-brand-foreground"
        >
          {icon}
        </span>
        <div>
          <h3 className="text-base font-semibold text-white">{title}</h3>
          <p className="mt-1 text-sm text-zinc-300">{description}</p>
        </div>
      </div>
      <div className="mt-auto">{children}</div>
    </div>
  );
}

// Event descriptions deliberately carry no step prose: the calendar can't
// show citations, and CLAUDE.md's rule is that no generated claim ships
// without one. Each event links to the official page and back to the
// checklist, where the cited details live.
function CalendarExport({
  items,
  guideKey,
  isEstimated,
}: {
  items: DatedStep[];
  guideKey: string;
  isEstimated: boolean;
}) {
  const [exportedCount, setExportedCount] = useState<number | null>(null);

  function exportCalendar() {
    const checklistUrl = window.location.href;
    const events = items.map(({ step, date }) => ({
      uid: `${guideKey}-${step.id}@una`,
      date,
      title: step.title,
      description: [
        "Aim to have this done by this date. It's a suggested target from Una, not an official deadline.",
        step.where.url ? `Where to do it: ${step.where.label} — ${step.where.url}` : null,
        isEstimated ? "Date estimated from the arrival date you guessed." : null,
        `Details and sources in your Una checklist: ${checklistUrl}`,
      ]
        .filter(Boolean)
        .join("\n\n"),
      url: step.where.url || null,
    }));
    downloadIcs("una-checklist.ics", buildIcs(events, new Date()));
    setExportedCount(events.length);
    track("calendar_export", { count: events.length });
  }

  const count = items.length;
  return (
    <CtaTile
      icon={<CalendarIcon />}
      title="Add to your calendar"
      description={
        count > 0
          ? `${count} upcoming date${count === 1 ? "" : "s"}, each with a reminder a week and a day before. In Google Calendar, your own notification settings apply instead.`
          : "Reminders a week and a day before each step, in the calendar you already use."
      }
    >
      {count > 0 ? (
        <div className="flex flex-col gap-2">
          <button
            type="button"
            onClick={exportCalendar}
            className={`w-full rounded-lg bg-brand px-4 py-2.5 text-sm font-semibold text-brand-foreground hover:bg-brand-hover ${CTA_FOCUS}`}
          >
            Add to my calendar
          </button>
          {exportedCount !== null && (
            <p role="status" className="text-xs text-zinc-300">
              Downloaded a calendar file with {exportedCount} date{exportedCount === 1 ? "" : "s"} — open it to add
              them. If your dates change, download it again and the same events will update.
            </p>
          )}
        </div>
      ) : (
        <p className="text-sm text-zinc-300">
          Nothing coming up to add — every remaining step is done or doesn&apos;t apply.
        </p>
      )}
    </CtaTile>
  );
}

// Placed after every phase, as the closing call to action once the student
// has seen the whole checklist; inverted (dark) so it reads as the page's
// one strong ask rather than another content card.
function RemindersCard({
  calendarItems,
  guide,
  arrivalDate,
  isEstimated,
  profileKey,
}: {
  calendarItems: DatedStep[];
  guide: Guide;
  arrivalDate: Date;
  isEstimated: boolean;
  profileKey: string;
}) {
  return (
    <section aria-labelledby="reminders-heading" className="scroll-mt-6 rounded-2xl bg-zinc-900 p-5 text-white shadow-lg sm:p-6 print:hidden">
      <p className="text-xs font-semibold uppercase tracking-wide text-brand">Stay on track</p>
      <h2 id="reminders-heading" tabIndex={-1} className="mt-1 text-xl font-semibold focus:outline-none">
        Never miss a deadline
      </h2>
      <p className="mt-1 text-sm text-zinc-300">
        Add your deadlines to your calendar, with a reminder a week and a day before each one.
      </p>
      <div className="mt-5 grid gap-3 md:grid-cols-2">
        <CalendarExport
          items={calendarItems}
          guideKey={cacheKey(guide.bucket_signature, guide.program_level)}
          isEstimated={isEstimated}
        />
        <CtaTile
          icon={<MailIcon />}
          title="Email reminders (coming soon)"
          description="We're not sending emails yet. Leave your address and we'll use it for reminders a week and a day before each deadline once they launch."
        >
          <ReminderOptIn guide={guide} arrivalDate={arrivalDate} profileKey={profileKey} />
        </CtaTile>
      </div>
    </section>
  );
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// SAA-45: opt-in capture only -- actual sending is a separate, still-gated
// track (SAA-24, the product owner's sending domain + unsubscribe
// mechanism). One opt-in covers every future deadline in this specific
// guide (no per-step selection), matching docs/prd.md's "email deadline
// reminders" framing rather than a step-by-step subscription model.
function ReminderOptIn({ guide, arrivalDate, profileKey }: { guide: Guide; arrivalDate: Date; profileKey: string }) {
  const [optedIn, setOptedIn] = useState(() => hasOptedIn(profileKey));
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<"idle" | "submitting" | "error">("idle");

  if (optedIn) {
    return (
      <p className="text-sm font-medium text-white">
        <span aria-hidden className="text-brand">✓ </span>
        Saved. We&apos;ll email you before your deadlines once reminders launch.
      </p>
    );
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!EMAIL_RE.test(email)) {
      setStatus("error");
      return;
    }
    setStatus("submitting");
    try {
      const res = await fetch("/api/reminders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email,
          bucket_signature: guide.bucket_signature,
          program_level: guide.program_level,
          arrival_date: toDateParam(arrivalDate),
          content_version: guide.content_version,
        }),
      });
      if (!res.ok) throw new Error("request failed");
      markOptedIn(profileKey);
      setOptedIn(true);
      track("reminder_opt_in");
    } catch {
      setStatus("error");
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-2">
      <label htmlFor="reminder-email" className="sr-only">
        Email address
      </label>
      <div className="flex flex-col gap-2">
        <input
          id="reminder-email"
          type="email"
          required
          value={email}
          onChange={(e) => {
            setEmail(e.target.value);
            if (status === "error") setStatus("idle");
          }}
          placeholder="you@example.com"
          className={`w-full rounded-lg border border-zinc-600 bg-white px-3 py-2.5 text-sm text-zinc-900 placeholder:text-zinc-600 ${CTA_FOCUS}`}
        />
        <button
          type="submit"
          disabled={status === "submitting"}
          className={`w-full rounded-lg bg-brand px-4 py-2.5 text-sm font-semibold text-brand-foreground hover:bg-brand-hover disabled:opacity-50 ${CTA_FOCUS}`}
        >
          {status === "submitting" ? "Saving…" : "Save my email"}
        </button>
      </div>
      {status === "error" && (
        <p className="text-xs text-red-400">Something went wrong — check your email address and try again.</p>
      )}
    </form>
  );
}

function Timeline({
  guide,
  arrivalDate,
  isExactMatch,
  unmappedCountry,
  isEstimated,
  feedbackContext,
  hasContentChanged,
}: {
  guide: Guide;
  arrivalDate: Date;
  isExactMatch: boolean;
  unmappedCountry: string | null;
  isEstimated: boolean;
  feedbackContext: FeedbackContext;
  hasContentChanged: boolean;
}) {
  const today = new Date();
  // Checkbox state is scoped to the full profile -- bucket + level +
  // arrival date, not just the guide's own content cache key (see
  // progress.ts) -- so two students sharing the same cached guide, or a
  // shared link landing someone on the same bucket+level with a different
  // arrival date, never see each other's progress.
  const profileKey = `${cacheKey(guide.bucket_signature, guide.program_level)}::${arrivalDate.getTime()}`;

  const daysSinceArrival = daysBetween(arrivalDate, today);
  const isWellPastWindow = daysSinceArrival > WELL_PAST_WINDOW_DAYS;

  const isCheckable = (s: Step) => effectiveState(s) !== "no_source";
  const checkboxStepIds = guide.steps.filter(isCheckable).map((s) => s.id);
  const statuses = useAllStepStatuses(profileKey, checkboxStepIds);
  const isResolvedStatus = (id: string) => statuses[id] === "done" || statuses[id] === "not_applicable";
  const allDone = checkboxStepIds.length > 0 && checkboxStepIds.every(isResolvedStatus);
  const hasCheckedAStep = checkboxStepIds.some((id) => statuses[id] !== "not_done");

  const groups: PhaseGroup[] = PHASES.map((phase) => {
    const steps = guide.steps
      .filter((s) => phaseForOffset(s.offset_days).key === phase.key)
      .sort((a, b) => a.offset_days - b.offset_days);
    const checkable = steps.filter(isCheckable);
    return {
      phase,
      steps,
      isPast: steps.every((s) => daysBetween(resolveStepDate(arrivalDate, s), today) > 0),
      isResolved: checkable.length > 0 && checkable.every((s) => isResolvedStatus(s.id)),
      doneCount: checkable.filter((s) => statuses[s.id] === "done").length,
      trackableCount: checkable.filter((s) => statuses[s.id] !== "not_applicable").length,
    };
  }).filter((group) => group.steps.length > 0);

  // Current phase = the first one that still has a date today or later.
  // Past the end of the checklist entirely, fall back to the last phase
  // so something is still open.
  const firstUpcoming = groups.findIndex((g) => !g.isPast);
  const currentIndex = firstUpcoming === -1 ? groups.length - 1 : firstUpcoming;
  const currentKey = groups[currentIndex]?.phase.key;

  const totalDone = groups.reduce((sum, g) => sum + g.doneCount, 0);
  const totalTrackable = groups.reduce((sum, g) => sum + g.trackableCount, 0);

  const nextUp =
    guide.steps
      .filter((s) => isCheckable(s) && statuses[s.id] === "not_done")
      .map((s) => ({ step: s, date: resolveStepDate(arrivalDate, s) }))
      .sort((a, b) => a.date.getTime() - b.date.getTime() || a.step.offset_days - b.step.offset_days)[0]?.step ??
    null;

  // Calendar export: only what's still ahead -- past dates would just be
  // clutter, and a step that's done or doesn't apply needs no reminder.
  const calendarItems: DatedStep[] = guide.steps
    .map((s) => ({ step: s, date: resolveStepDate(arrivalDate, s) }))
    .filter(({ step, date }) => daysBetween(today, date) >= 0 && !isResolvedStatus(step.id))
    .sort((a, b) => a.date.getTime() - b.date.getTime());

  // One number per step, in date order across the whole guide -- dry-run
  // participants asked for big step numbers so the order is obvious.
  const orderedSteps = [...guide.steps].sort((a, b) => a.offset_days - b.offset_days);
  const stepNumbers: Record<string, number> = Object.fromEntries(orderedSteps.map((s, i) => [s.id, i + 1]));

  const [openPhases, setOpenPhases] = useState<Set<string>>(() => new Set(currentKey ? [currentKey] : []));
  const [openDetails, setOpenDetails] = useState<Set<string>>(() => new Set());

  function toggleDetails(stepId: string) {
    setOpenDetails((prev) => {
      const next = new Set(prev);
      if (next.has(stepId)) next.delete(stepId);
      else next.add(stepId);
      return next;
    });
  }

  function jumpToReminders() {
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const heading = document.getElementById("reminders-heading");
    heading?.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "start" });
    heading?.focus({ preventScroll: true });
  }

  function togglePhase(phaseKey: string) {
    setOpenPhases((prev) => {
      const next = new Set(prev);
      if (next.has(phaseKey)) next.delete(phaseKey);
      else next.add(phaseKey);
      return next;
    });
  }

  // flushSync so the target panel is un-hidden (and has layout) before we
  // scroll to something inside it.
  function revealPhase(phaseKey: string, scrollTargetId: string, focusTargetId: string) {
    flushSync(() => setOpenPhases((prev) => (prev.has(phaseKey) ? prev : new Set(prev).add(phaseKey))));
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    document.getElementById(scrollTargetId)?.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "start" });
    document.getElementById(focusTargetId)?.focus({ preventScroll: true });
  }

  // "First deep scroll" — both this and hasCheckedAStep only ever go
  // false -> true, so once the rating card appears it never disappears.
  const [hasScrolledDeep, setHasScrolledDeep] = useState(false);
  useEffect(() => {
    function onScroll() {
      const scrollable = document.documentElement.scrollHeight - window.innerHeight;
      if (scrollable > 0 && window.scrollY / scrollable > 0.5) {
        setHasScrolledDeep(true);
      }
    }
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const showRatingCard = allDone || hasCheckedAStep || hasScrolledDeep;

  return (
    <>
      {showRatingCard && <FloatingRatingButton allDone={allDone} feedbackContext={feedbackContext} />}
      <div className="flex flex-col gap-8">
        {hasContentChanged && (
          <div className="rounded-xl border border-brand bg-brand/10 p-4 text-sm text-zinc-800 dark:text-zinc-100">
            We&apos;ve updated this checklist since your last visit — take a look at what&apos;s changed below.
          </div>
        )}
        {unmappedCountry && (
          <div
            role="note"
            className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-100"
          >
            <p className="font-semibold">
              We haven&apos;t checked the entry rules for {unmappedCountry} yet.
            </p>
            <p className="mt-1">
              Confirm what you need on IRCC&apos;s{" "}
              <a
                href={IRCC_VISA_CHECK_URL}
                target="_blank"
                rel="noreferrer"
                onClick={() => track("outbound_click", { step_id: "unmapped-visa-check", host: "www.canada.ca" })}
                className="font-semibold underline underline-offset-2"
              >
                &lsquo;Check if you need a visa or eTA&rsquo; page
              </a>
              . Below are only the steps that apply to every international student.
            </p>
          </div>
        )}
        {!isExactMatch && (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-200">
            Your exact situation isn&apos;t covered yet — showing the closest match we have.
          </div>
        )}
        {guide.program_level === "undergraduate" && (
          <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-4 text-sm text-zinc-700 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300">
            This path is newer and less tested than the graduate path — let us know if something looks off.
          </div>
        )}
        {isWellPastWindow && (
          <div className="rounded-xl border border-zinc-300 bg-zinc-50 p-4 text-sm text-zinc-700 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300">
            It&apos;s been over six weeks since you landed — you&apos;re past the window this checklist is built for,
            so some of what&apos;s below may no longer be relevant.
          </div>
        )}
        {groups.length > 0 && (
          <JourneyStepper
            groups={groups}
            currentIndex={currentIndex}
            doneCount={totalDone}
            trackableCount={totalTrackable}
            onSelect={(phaseKey) => revealPhase(phaseKey, phaseAnchorId(phaseKey), phaseButtonId(phaseKey))}
          />
        )}
        {/* The reminders card stays at the end of the page, but no dry-run
            participant scrolled that far on their own -- this gets them
            there from the top (docs/decisions.md item 26). */}
        <div className="-mt-4 flex flex-wrap gap-2 print:hidden">
          {!isWellPastWindow && (
            <button type="button" onClick={jumpToReminders} className={TOOLBAR_BUTTON}>
              <BellIcon />
              Remind me
            </button>
          )}
          <button type="button" onClick={() => window.print()} className={TOOLBAR_BUTTON}>
            <PrinterIcon />
            Save or print
          </button>
        </div>
        {nextUp ? (
          <NextUpCard
            key={nextUp.id}
            step={nextUp}
            number={stepNumbers[nextUp.id]}
            total={orderedSteps.length}
            arrivalDate={arrivalDate}
            isEstimated={isEstimated}
            profileKey={profileKey}
            onSeeDetails={() => {
              setOpenDetails((prev) => (prev.has(nextUp.id) ? prev : new Set(prev).add(nextUp.id)));
              revealPhase(phaseForOffset(nextUp.offset_days).key, stepAnchorId(nextUp.id), stepAnchorId(nextUp.id));
            }}
          />
        ) : (
          allDone && (
            <div className="rounded-xl border-2 border-brand p-4 text-sm text-zinc-800 dark:text-zinc-100">
              You&apos;re all caught up — every step is done or marked as not applicable.
            </div>
          )
        )}
        <div className="flex flex-col gap-3">
          {groups.map((group, i) => (
            <PhaseAccordion
              key={group.phase.key}
              group={group}
              isCurrent={i === currentIndex}
              isOpen={openPhases.has(group.phase.key)}
              onToggle={() => togglePhase(group.phase.key)}
              arrivalDate={arrivalDate}
              isEstimated={isEstimated}
              feedbackContext={feedbackContext}
              profileKey={profileKey}
              stepNumbers={stepNumbers}
              openDetails={openDetails}
              onToggleDetails={toggleDetails}
            />
          ))}
        </div>
        {/* Not worth offering reminders once the guide is past its own
            coverage window -- there's nothing upcoming left to remind
            anyone about. */}
        {!isWellPastWindow && (
          <RemindersCard
            calendarItems={calendarItems}
            guide={guide}
            arrivalDate={arrivalDate}
            isEstimated={isEstimated}
            profileKey={profileKey}
          />
        )}
      </div>
    </>
  );
}

function GuideView() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const [result, setResult] = useState<{
    key: string;
    guide: Guide;
    isExactMatch: boolean;
    // Set when the citizenship has no entry rules in Una (docs/decisions.md 28).
    unmappedCountry: string | null;
  } | null>(null);
  const [notFoundKey, setNotFoundKey] = useState<string | null>(null);
  const [feedbackMeta, setFeedbackMeta] = useState<{ key: string; profileHash: string | null; loadedAt: number } | null>(
    null
  );
  const [changeInfo, setChangeInfo] = useState<{ key: string; versionDelta: number } | null>(null);

  const urlCitizenship = searchParams.get("c");
  const urlLevel = searchParams.get("l");
  const urlDate = searchParams.get("d");
  const urlEstimate = searchParams.get("e");
  const hasUrlProfile = urlCitizenship !== null && urlDate !== null;

  // URL params -> localStorage -> fresh start (CLAUDE.md's architectural
  // constraint), never the other way -- localStorage is only ever
  // consulted when the URL is missing pieces, so a shared link always
  // builds the recipient their own guide rather than handing them
  // whichever profile is sitting in their own browser's storage.
  const stored = hasUrlProfile ? null : loadProfile();

  const citizenshipCode = urlCitizenship ?? stored?.c ?? null;
  const level = parseLevel(urlLevel ?? stored?.l ?? null);
  const rawDate = urlDate ?? stored?.d ?? null;
  const arrivalDate = parseArrivalDate(rawDate);
  const isEstimated = (urlEstimate ?? stored?.e) === "1";

  const arrivalDateValue = arrivalDate?.getTime() ?? null;
  const isValid = citizenshipCode !== null && arrivalDateValue !== null;
  const requestKey = `${citizenshipCode}|${level}|${arrivalDateValue}`;

  // Keeps the URL and localStorage in sync with whatever profile actually
  // resolved -- the URL because "profile lives in the URL" is what makes
  // this shareable, localStorage because that's what makes a bare
  // `/guide` visit resolve to something instead of "fresh start".
  // Self-limiting: once the URL carries the profile, hasUrlProfile flips
  // true and this stops replacing it.
  useEffect(() => {
    if (!isValid || !citizenshipCode || !rawDate) return;
    const levelParam = urlLevel ?? stored?.l ?? "grad";
    saveProfile({ c: citizenshipCode, d: rawDate, l: levelParam, e: isEstimated ? "1" : undefined });
    if (!hasUrlProfile) {
      const params = new URLSearchParams({ c: citizenshipCode, d: rawDate, l: levelParam });
      if (isEstimated) params.set("e", "1");
      router.replace(`/guide?${params.toString()}`);
    }
  }, [isValid, citizenshipCode, rawDate, isEstimated, hasUrlProfile, urlLevel, stored?.l, router]);

  useEffect(() => {
    if (!isValid || !citizenshipCode) return;
    let cancelled = false;
    const startedAt = performance.now();
    const bucket = resolveBucket(citizenshipCode);
    // No entry rules for this citizenship: show only the steps that apply to
    // everyone, flagged, rather than another country's checklist.
    const unmappedCountry = bucket ? null : (countryLabel(citizenshipCode) ?? citizenshipCode);
    const loading = bucket
      ? loadGuideForSignature(bucket, level)
      : loadUnmappedGuide(level).then((guide) => (guide ? { guide, isExactMatch: true } : null));
    loading.then(async (loaded) => {
      if (cancelled) return;
      if (!loaded) {
        setNotFoundKey(requestKey);
        return;
      }
      setResult({ key: requestKey, ...loaded, unmappedCountry });
      const loadedAt = Date.now(); // fine here — this runs in a .then() callback, not during render
      setFeedbackMeta({ key: requestKey, profileHash: null, loadedAt });

      // Return-visit resolution (docs/prd.md's guide-level "return visit"
      // state): compares against the last content_version this browser
      // saw for this specific guide, fires the retention event either
      // way, and surfaces a change banner only when content actually
      // moved forward.
      const visitCacheKey = cacheKey(loaded.guide.bucket_signature, loaded.guide.program_level);
      const visitInfo = recordVisit(visitCacheKey, loaded.guide.content_version);
      if (visitInfo) {
        setChangeInfo({ key: requestKey, versionDelta: visitInfo.versionDelta });
        track("return_visit", {
          days_since_last: visitInfo.daysSinceLast,
          version_delta: visitInfo.versionDelta,
        });
      }

      const sessionId = getSessionId();
      const profileHash = sessionId
        ? await computeProfileHash(`${bucket ? signatureString(bucket) : UNMAPPED_SIGNATURE}|${level}`, sessionId)
        : null;
      if (cancelled) return;
      setFeedbackMeta({ key: requestKey, profileHash, loadedAt });

      track("guide_generated", {
        profile_hash: profileHash,
        content_version: loaded.guide.content_version,
        latency_ms: Math.round(performance.now() - startedAt),
      });
    });
    return () => {
      cancelled = true;
    };
  }, [isValid, citizenshipCode, level, requestKey]);

  const status: "resolving" | "ready" | "not_found" =
    result?.key === requestKey ? "ready" : notFoundKey === requestKey ? "not_found" : "resolving";

  return (
    <div className="min-h-screen bg-white dark:bg-black">
      {/* Extra bottom padding so the floating rating star never covers the
          footer when scrolled to the end. */}
      <main className="mx-auto flex max-w-2xl flex-col gap-6 px-4 pt-12 pb-24 sm:px-8">
        {/* No visible page title elsewhere on this screen -- sr-only so
            screen reader users still land on a real heading (WCAG 1.3.1 /
            2.4.6), without changing the visual design. */}
        <h1 className="sr-only">Your checklist</h1>
        <SiteHeader>
          <Link href="/" className="font-medium text-zinc-700 underline underline-offset-2 dark:text-zinc-300">
            Start over
          </Link>
        </SiteHeader>

        {!isValid && (
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            Missing some details.{" "}
            <Link href="/intake" className="underline underline-offset-2">
              Go back and fill in the form
            </Link>
            .
          </p>
        )}

        {isValid && status === "resolving" && <ResolvingSkeleton />}

        {isValid && status === "not_found" && (
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            We don&apos;t have a checklist ready for this yet — check back soon.
          </p>
        )}

        {isValid && status === "ready" && result && arrivalDate && (
          <Timeline
            guide={result.guide}
            arrivalDate={arrivalDate}
            isExactMatch={result.isExactMatch}
            unmappedCountry={result.unmappedCountry}
            isEstimated={isEstimated}
            feedbackContext={{
              // feedbackMeta is set in the same batch as `result` (see the
              // effect above), so by the time `result` renders with a
              // matching key, feedbackMeta does too — this fallback is
              // just for TypeScript, not an expected runtime path, so it
              // uses a static sentinel rather than calling Date.now()
              // during render (impure — not allowed in a component body).
              profileHash: feedbackMeta?.key === requestKey ? feedbackMeta.profileHash : null,
              contentVersion: result.guide.content_version,
              guideLoadedAt: feedbackMeta?.key === requestKey ? feedbackMeta.loadedAt : 0,
            }}
            hasContentChanged={changeInfo?.key === requestKey && changeInfo.versionDelta > 0}
          />
        )}

        <footer className="border-t border-zinc-200 pt-4 text-sm text-zinc-700 dark:border-zinc-800 dark:text-zinc-300">
          <p>{BUILT_BY}</p>
        </footer>
      </main>
    </div>
  );
}

export default function GuidePage() {
  return (
    <Suspense fallback={null}>
      <GuideView />
    </Suspense>
  );
}
