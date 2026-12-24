import { parseBibTeXInline } from './bibtexInline';

/** "Lovelace, Ada" becomes "Ada Lovelace". */
export function firstNameFirst(name: string): string {
  if (!name.includes(',')) return name;

  const parts = name.split(',').map(p => p.trim());
  return `${parts[1]} ${parts[0]}`;
}

export function normalizePersonNameForMatch(name: string): string {
  return name.toLowerCase().replace(/[\s.,'’`"()\-_/]/g, '');
}

export function buildNameVariants(name: string): Set<string> {
  const variants = new Set<string>();
  const cleaned = parseBibTeXInline(name).plainText.toLowerCase().trim();

  if (!cleaned) {
    return variants;
  }

  variants.add(cleaned);

  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length === 2) {
    variants.add(`${parts[1]} ${parts[0]}`);
  }

  return variants;
}
