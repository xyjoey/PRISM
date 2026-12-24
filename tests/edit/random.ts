import fc from 'fast-check';

/** The quick run belongs to the test suite. For a long run set FUZZ_RUNS, and FUZZ_SEED to repeat one. */
export const fuzz = (quickRuns: number) => ({
  numRuns: Number(process.env.FUZZ_RUNS ?? quickRuns),
  seed: process.env.FUZZ_SEED ? Number(process.env.FUZZ_SEED) : undefined,
});

/** Picks one item with any random number. */
export function pick<T>(items: readonly T[], at: number): T {
  return items[at % items.length];
}

export const plainText = fc.oneof(
  { weight: 4, arbitrary: fc.constantFrom('Paper', 'A talk in Paris', '中文：标题', 'Straße # 5', 'a "quoted" word', "it's", 'C:\\dir\\', 'x = 1', '[link](https://a.b/c?d=1&e=%20)', '🎉 party', '', ' ', 'true', '2024', '2024-05-01', '{x}', '@home', '- item', '---', 'a: b', '50%', '"', "'", '#', ',', '\t tab') },
  { weight: 1, arbitrary: fc.string({ unit: 'binary', maxLength: 12 }).filter((text) => !/\p{Surrogate}|\r/u.test(text)) },
);

/** Numbers that drive one random change. */
export const step = fc.record({ kind: fc.nat(), at: fc.nat(), to: fc.nat(), text: plainText });
export type Step = typeof step extends fc.Arbitrary<infer T> ? T : never;

/** Data in a form that shows every difference: dates apart from strings, and no Windows line endings in strings. */
export function plain(value: unknown): unknown {
  if (value instanceof Date) return `date ${value.toISOString()}`;
  if (typeof value === 'string') return `text ${value.replaceAll('\r\n', '\n')}`;
  if (Array.isArray(value)) return value.map(plain);
  if (typeof value === 'object' && value !== null) return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, plain(item)]));
  return value;
}

/** A deep copy that keeps TOML dates. */
export function copy<T>(value: T): T {
  if (Array.isArray(value)) return value.map(copy) as T;
  if (typeof value !== 'object' || value === null || value instanceof Date) return value;
  return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, copy(item)])) as T;
}
