import { type ClassValue, clsx } from "clsx";

export function cn(...inputs: ClassValue[]) {
  return clsx(inputs);
}

export type HeadingLevel = 'h2' | 'h3' | 'h4' | 'h5';

/** For headings below one of this level. Screen readers show them all as a list, in which no level should be missing. */
export const levelBelow = (level: HeadingLevel) => `h${Math.min(Number(level[1]) + 1, 5)}` as HeadingLevel;
