import { UNMAPPED_COUNTRIES } from "./countries";

// Citizenship -> bucket resolution (client-side, architecture.md §5).
//
// Real IRCC data researched 2026-09-24 (eTA-eligible list, biometrics
// exemptions, and the Designated Countries/Territories medical-exam
// table fetched directly from canada.ca) for a representative set of
// UBC's actual top source countries (China, India, USA, Iran per UBC's
// own enrolment report) plus other common ones. This is NOT exhaustive
// across all ~190 citizenships. Every other country is listed in
// countries.ts with no entry rules: choosing one shows only the steps that
// apply to everyone plus a note pointing to IRCC, never another country's
// rules (docs/decisions.md item 28 -- they used to fall back silently to
// DEFAULT_BUCKET).
//
// funds_evidence and currency_corridor are coarser simplifications (see
// docs/prd.md's bucket table) without an equally authoritative single
// source — flagged here rather than presented as equally verified.

export type EntryDocument = "eta" | "visa_required";
export type Biometrics = "required" | "exempt";
export type MedicalExam = "required" | "not_required";
export type FundsEvidence = "standard" | "country_programme_variant";
export type CurrencyCorridor = "major" | "restricted";

export interface BucketSignature {
  entry_document: EntryDocument;
  biometrics: Biometrics;
  medical_exam: MedicalExam;
  funds_evidence: FundsEvidence;
  currency_corridor: CurrencyCorridor;
}

export function signatureString(b: BucketSignature): string {
  return [
    b.entry_document,
    b.biometrics,
    b.medical_exam,
    b.funds_evidence,
    b.currency_corridor,
  ].join("-");
}

// Same signature as pipeline/run_pilot.py's PILOT_BUCKET, the first guide
// the product owner reviewed. Used only as the source of the steps that
// apply to everyone for unmapped countries (guide.ts loadUnmappedGuide).
export const DEFAULT_BUCKET: BucketSignature = {
  entry_document: "visa_required",
  biometrics: "required",
  medical_exam: "required",
  funds_evidence: "country_programme_variant",
  currency_corridor: "restricted",
};

export interface CitizenshipEntry {
  code: string;
  label: string;
  aliases: string[];
  bucket: BucketSignature;
}

export const CITIZENSHIPS: CitizenshipEntry[] = [
  { code: "CN", label: "China", aliases: ["PRC", "Mainland China"], bucket: { entry_document: "visa_required", biometrics: "required", medical_exam: "required", funds_evidence: "country_programme_variant", currency_corridor: "restricted" } },
  { code: "IN", label: "India", aliases: ["Bharat"], bucket: { entry_document: "visa_required", biometrics: "required", medical_exam: "required", funds_evidence: "country_programme_variant", currency_corridor: "restricted" } },
  { code: "US", label: "United States", aliases: ["USA", "US", "America"], bucket: { entry_document: "eta", biometrics: "exempt", medical_exam: "not_required", funds_evidence: "standard", currency_corridor: "major" } },
  { code: "IR", label: "Iran", aliases: ["Persia"], bucket: { entry_document: "visa_required", biometrics: "required", medical_exam: "not_required", funds_evidence: "country_programme_variant", currency_corridor: "restricted" } },
  { code: "KR", label: "South Korea", aliases: ["Korea", "Republic of Korea"], bucket: { entry_document: "eta", biometrics: "required", medical_exam: "required", funds_evidence: "standard", currency_corridor: "major" } },
  { code: "HK", label: "Hong Kong", aliases: ["Hong Kong SAR"], bucket: { entry_document: "eta", biometrics: "required", medical_exam: "required", funds_evidence: "standard", currency_corridor: "major" } },
  { code: "NG", label: "Nigeria", aliases: [], bucket: { entry_document: "visa_required", biometrics: "required", medical_exam: "required", funds_evidence: "country_programme_variant", currency_corridor: "restricted" } },
  { code: "FR", label: "France", aliases: [], bucket: { entry_document: "eta", biometrics: "required", medical_exam: "not_required", funds_evidence: "standard", currency_corridor: "major" } },
  { code: "VN", label: "Vietnam", aliases: ["Viet Nam"], bucket: { entry_document: "visa_required", biometrics: "required", medical_exam: "required", funds_evidence: "country_programme_variant", currency_corridor: "restricted" } },
  { code: "MX", label: "Mexico", aliases: [], bucket: { entry_document: "visa_required", biometrics: "required", medical_exam: "not_required", funds_evidence: "standard", currency_corridor: "major" } },
  { code: "BR", label: "Brazil", aliases: [], bucket: { entry_document: "visa_required", biometrics: "required", medical_exam: "required", funds_evidence: "standard", currency_corridor: "major" } },
  { code: "BD", label: "Bangladesh", aliases: [], bucket: { entry_document: "visa_required", biometrics: "required", medical_exam: "required", funds_evidence: "country_programme_variant", currency_corridor: "restricted" } },
  { code: "JP", label: "Japan", aliases: [], bucket: { entry_document: "eta", biometrics: "required", medical_exam: "not_required", funds_evidence: "standard", currency_corridor: "major" } },
  { code: "GB", label: "United Kingdom", aliases: ["UK", "Britain", "Great Britain"], bucket: { entry_document: "eta", biometrics: "required", medical_exam: "not_required", funds_evidence: "standard", currency_corridor: "major" } },
  { code: "PK", label: "Pakistan", aliases: [], bucket: { entry_document: "visa_required", biometrics: "required", medical_exam: "required", funds_evidence: "country_programme_variant", currency_corridor: "restricted" } },
  { code: "PH", label: "Philippines", aliases: [], bucket: { entry_document: "visa_required", biometrics: "required", medical_exam: "required", funds_evidence: "country_programme_variant", currency_corridor: "restricted" } },
  { code: "DE", label: "Germany", aliases: [], bucket: { entry_document: "eta", biometrics: "required", medical_exam: "not_required", funds_evidence: "standard", currency_corridor: "major" } },
  { code: "ID", label: "Indonesia", aliases: [], bucket: { entry_document: "visa_required", biometrics: "required", medical_exam: "required", funds_evidence: "country_programme_variant", currency_corridor: "restricted" } },
  { code: "SA", label: "Saudi Arabia", aliases: ["KSA"], bucket: { entry_document: "visa_required", biometrics: "required", medical_exam: "not_required", funds_evidence: "standard", currency_corridor: "major" } },
  { code: "TW", label: "Taiwan", aliases: [], bucket: { entry_document: "eta", biometrics: "required", medical_exam: "not_required", funds_evidence: "standard", currency_corridor: "major" } },
  { code: "AU", label: "Australia", aliases: [], bucket: { entry_document: "eta", biometrics: "required", medical_exam: "not_required", funds_evidence: "standard", currency_corridor: "major" } },
];

// One option in the citizenship picker: a mapped citizenship (its own entry
// rules) or an unmapped country (steps that apply to everyone + IRCC note).
export interface CountryOption {
  code: string;
  label: string;
  mapped: boolean;
}

const ALL_COUNTRIES: (CountryOption & { aliases: string[] })[] = [
  ...CITIZENSHIPS.map((c) => ({ code: c.code, label: c.label, aliases: c.aliases, mapped: true })),
  ...UNMAPPED_COUNTRIES.map((c) => ({ code: c.code, label: c.label, aliases: [], mapped: false })),
];

const byLabel = (a: CountryOption, b: CountryOption) => a.label.localeCompare(b.label, "en");

/** Alphabetical, so a country is easy to find by scanning (team feedback,
 * docs/decisions.md item 23). When typing, names that start with the
 * query come first ("In" → India, Indonesia before anything containing
 * "in"), each group still alphabetical. */
export function searchCitizenships(query: string): CountryOption[] {
  const strip = ({ code, label, mapped }: CountryOption) => ({ code, label, mapped });
  const q = query.trim().toLowerCase();
  if (!q) return ALL_COUNTRIES.map(strip).sort(byLabel);
  const matches = ALL_COUNTRIES.filter(
    (c) =>
      c.label.toLowerCase().includes(q) ||
      c.code.toLowerCase() === q ||
      c.aliases.some((a) => a.toLowerCase().includes(q))
  );
  const startsWith = (c: CountryOption) => c.label.toLowerCase().startsWith(q);
  return [...matches.filter(startsWith).sort(byLabel), ...matches.filter((c) => !startsWith(c)).sort(byLabel)].map(strip);
}

/** The citizenship's own checked bucket, or null if Una has no entry rules
 * for it -- callers must then show the unmapped view, never guess. */
export function resolveBucket(code: string): BucketSignature | null {
  const entry = CITIZENSHIPS.find((c) => c.code === code);
  return entry ? entry.bucket : null;
}

/** Display name for any code in the picker (mapped or not), else null. */
export function countryLabel(code: string): string | null {
  return ALL_COUNTRIES.find((c) => c.code === code)?.label ?? null;
}
