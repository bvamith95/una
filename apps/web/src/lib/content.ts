// Landing page content. The source strip's date is a placeholder until the
// content pipeline (pipeline/) publishes a real manifest with per-source
// last_verified dates (docs/architecture.md §3) — wire this up in Week 2.

// Keep this list to what the published guides actually contain — it's a
// promise. "Newcomer banking & credit" was listed here before any guide had
// a banking step (fixed 2026-09-30, docs/decisions.md item 24); credit
// cards still aren't covered.
export const SCOPE_ITEMS = [
  "Study permit & biometrics",
  "Medical exam & port of entry",
  "Checking your permit at the border",
  "Co-op & work placement eligibility",
  "Tuition payment & transfers",
  "Opening a bank account",
  "Provincial & interim health coverage",
  "Social Insurance Number (SIN)",
] as const;

export const HOUSING_LINKS = [
  { label: "UBC Student Housing", url: "https://you.ubc.ca/student-housing/" },
  {
    label: "UBC Facebook roommates group",
    url: "https://www.facebook.com/groups/ubcroommates/",
  },
] as const;

export const SOURCE_ORGANISATIONS = [
  "UBC",
  "IRCC",
  "Government of BC",
  "Service Canada",
  "CRA",
  "Financial Consumer Agency of Canada",
] as const;

// The oldest last_verified date across published guides' sources, so
// "last checked" never overstates freshness. Update when the pipeline
// re-verifies the older sources.
export const CONTENT_LAST_CHECKED = "2026-09-24";
