/** A small coloured label, such as "Best Paper". */
export interface Badge {
  label: string;
  /** A CSS colour. The theme's accent colour if left out. */
  color?: string;
}

/** Text and colour that all badges of one name get. */
export interface BadgeConfig {
  name: string;
  label?: string;
  color?: string;
}
