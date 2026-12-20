import type { Fact } from "./types";

/** A line of the title sheet; nothing when the source does not know. */
export function fact(label: string, value: string | string[] | null | undefined): Fact[] {
  const text = Array.isArray(value) ? [...new Set(value.filter(Boolean))].join(", ") : value;
  return text ? [{ label, value: text }] : [];
}

export function frenchDate(date?: string | null): string | undefined {
  if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return undefined;
  // Read and written in UTC: the day must not move with the time zone.
  return new Date(`${date}T00:00:00Z`).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
}

export function frenchDuration(minutes?: number | null): string | undefined {
  if (!minutes) return undefined;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m} min`;
  return m === 0 ? `${h} h` : `${h} h ${String(m).padStart(2, "0")}`;
}

/** Out of ten, e.g. "8,1/10". */
export const frenchRating = (n: number) => `${n.toLocaleString("fr-FR", { maximumFractionDigits: 1 })}/10`;

/** Name in French of a country ("US") or a language ("en"). */
export function frenchName(type: "region" | "language", code?: string): string {
  if (!code) return "";
  try {
    const name = new Intl.DisplayNames("fr", { type }).of(code) ?? code;
    return name.charAt(0).toUpperCase() + name.slice(1);
  } catch {
    return code;
  }
}
