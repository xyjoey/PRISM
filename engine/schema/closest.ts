const simplify = (name: string) => name.toLowerCase().replace(/^[/.]+|\.(toml|md|bib)$/g, '').replace(/[-_\s]/g, '');

/** Number of letters to change, add, remove or swap to get from one word to the other. */
function distance(a: string, b: string): number {
  const rows = [Array.from({ length: b.length + 1 }, (_, index) => index)];

  for (let i = 1; i <= a.length; i += 1) {
    rows.push([i]);
    for (let j = 1; j <= b.length; j += 1) {
      const same = a[i - 1] === b[j - 1];
      rows[i][j] = Math.min(rows[i - 1][j] + 1, rows[i][j - 1] + 1, rows[i - 1][j - 1] + (same ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) rows[i][j] = Math.min(rows[i][j], rows[i - 2][j - 2] + 1);
    }
  }

  return rows[a.length][b.length];
}

/** The name that a misspelt one most likely stands for. */
export function closest(name: string, candidates: readonly string[]): string | undefined {
  const wanted = simplify(name);
  const allowed = wanted.length < 3 ? 0 : wanted.length < 8 ? 1 : 2;
  let best: string | undefined;
  let bestDistance = allowed + 1;

  for (const candidate of candidates) {
    const steps = distance(wanted, simplify(candidate));
    if (steps < bestDistance) {
      best = candidate;
      bestDistance = steps;
    }
  }

  return best;
}
