// Runs in Node as it is, so it imports nothing from "@/"
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

const monthNumber = (name: string) => MONTHS.indexOf(name.slice(0, 3).toLowerCase()) + 1;

/** The parts of "2025-11-18", "2025/11", "2025年11月18日", "20251118", "Nov 18, 2025" or "18 November 2025". */
function partsOf(text: string): Array<string | number | undefined> | undefined {
  const numbers = text.match(/^(\d{4})(?:\s*[-/.年]\s*(\d{1,2})(?:\s*[-/.月]\s*(\d{1,2}))?)?(?![\d/])/) ?? text.match(/^(\d{4})(\d{2})(\d{2})(?!\d)/);
  if (numbers) return numbers.slice(1);

  const [, monthFirst, day, year] = text.match(/^([a-z]{3,9})\.?\s+(?:(\d{1,2})(?:st|nd|rd|th)?,?\s+)?(\d{4})$/i) ?? [];
  if (monthFirst) return [year, monthNumber(monthFirst), day];

  const [, dayFirst, month, lastYear] = text.match(/^(\d{1,2})(?:st|nd|rd|th)?\.?\s+([a-z]{3,9})\.?,?\s+(\d{4})$/i) ?? [];
  return month ? [lastYear, monthNumber(month), dayFirst] : undefined;
}

/** A date as "2025-11-18", or as "2025-11" or "2025" if it says no more. Nothing if it is unclear. */
export function readDate(value: unknown): string | undefined {
  if (typeof value !== 'string' && typeof value !== 'number') return undefined;
  const parts = partsOf(String(value).trim());
  if (!parts) return undefined;

  const [year, month, day] = parts.map((part) => (part === undefined ? undefined : Number(part)));
  if (month === undefined) return String(year);
  const date = new Date(Date.UTC(year!, month - 1, day ?? 1));
  if (date.getUTCMonth() !== month - 1 || date.getUTCDate() !== (day ?? 1)) return undefined;
  return date.toISOString().slice(0, day === undefined ? 7 : 10);
}

/** "2025-11-18" in the words of a language, such as "November 18, 2025". */
export function formatDate(date: string, locale: string): string {
  const parts = date.split('-').length;
  const options: Intl.DateTimeFormatOptions = { year: 'numeric', month: parts > 1 ? 'long' : undefined, day: parts > 2 ? 'numeric' : undefined, timeZone: 'UTC' };
  return new Intl.DateTimeFormat(locale, options).format(new Date(date));
}
