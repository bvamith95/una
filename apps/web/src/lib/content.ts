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

// Owner-maintained, outside the citation pipeline (docs/decisions.md items
// 7 and 27). Replaced 2026-10-16 after the dry run found the old UBC link
// returning 404; all three are UBC Student Housing's own pages, approved by
// the product owner. The Facebook roommates group was dropped: UBC's own
// off-campus page warns about rental scams on non-UBC platforms.
export const HOUSING_LINKS = [
  {
    label: "Applying for UBC residence",
    url: "https://vancouver.housing.ubc.ca/getting-started/prospective/",
  },
  {
    label: "UBC housing for graduate students",
    url: "https://vancouver.housing.ubc.ca/getting-started/graduate-students/",
  },
  {
    label: "Finding a place off campus",
    url: "https://vancouver.housing.ubc.ca/other-housing/off-campus-housing/",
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

// Who built Una, on the landing page and under the checklist (pre-demo,
// docs/decisions.md item 28). "Government of BC" is included because both
// MSP steps cite it, so "every step" stays true.
export const BUILT_BY =
  "Built by Saath Group, a team of UBC MBA students. Every step links to the official IRCC, Government of Canada, Government of BC or UBC page it comes from, with the date we last checked it.";
