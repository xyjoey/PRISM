import type { CSSProperties } from 'react';

/** Style of something with the class `animate-fade-up` or `animate-fade-in`: how many others of its section come before it. */
export const comesAs = (place: number) => ({ '--place': place }) as CSSProperties;

/** Style of a section: how much of the page comes before it. What is in it follows from there. */
export const sectionComesAs = (place: number) => ({ '--section': place }) as CSSProperties;
