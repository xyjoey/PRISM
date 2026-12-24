// Finds differences and keeps what is needed to look into them.
import fs from 'node:fs';
import path from 'node:path';
import pixelmatch from 'pixelmatch';
import { PNG } from 'pngjs';
import { project, work } from './folders.mjs';

const show = (value) => (typeof value === 'string' ? value : JSON.stringify(value));

/** Returns the number of different pixels and, if there are any, a picture of them. */
function comparePixels(a, b) {
  const [one, two] = [PNG.sync.read(a), PNG.sync.read(b)];
  if (one.width !== two.width || one.height !== two.height) {
    return { count: Infinity, note: `${one.width}x${one.height} and ${two.width}x${two.height}` };
  }
  const picture = new PNG({ width: one.width, height: one.height });
  const count = pixelmatch(one.data, two.data, picture.data, one.width, one.height, { threshold: 0, includeAA: true });
  return { count, note: `${count} pixels`, picture: count ? PNG.sync.write(picture) : undefined };
}

/** Compares everything but the pictures of two captures. Returns one line of text for each kind of difference. */
function compareStates(reference, engine) {
  const found = [];
  for (const key of Object.keys(reference.state)) {
    const [a, b] = [reference.state[key], engine.state[key]];
    if (JSON.stringify(a) === JSON.stringify(b)) continue;

    if (Array.isArray(a)) {
      const line = a.findIndex((value, index) => JSON.stringify(value) !== JSON.stringify(b[index]));
      const index = line < 0 ? a.length : line;
      found.push(`${key}, line ${index + 1}:\n      1.3.4   ${show(a[index])}\n      engine  ${show(b[index])}`);
    } else {
      found.push(`${key}: 1.3.4 ${show(a)}, engine ${show(b)}`);
    }
  }
  return found;
}

const MOST_REPEATS = 8;

/**
 * Decides about one step from all captures of it so far, or returns undefined if it takes another repeat.
 *
 * Chance plays a part in 1.3.4 as well: browsers sometimes draw an edge one shade lighter after an animation, and it can
 * depend on the speed of the machine where the browser scrolls to. So a difference does not count if the two sides agree
 * later on, or if 1.3.4 shows several results and those of the engine are among them.
 */
function decide({ known, own }) {
  const [a, b] = [known, own].map((captures) => captures.map(({ state }) => JSON.stringify(state)));
  const agreed = a[0] === b[0] || a.filter((state, index) => state === b[index]).length > 1 || b.every((state) => a.includes(state));
  if (agreed && known.some((one) => own.some((two) => one.image.equals(two.image)))) return 'same';

  const varies = new Set(a).size > 1;
  return a.length > (varies ? MOST_REPEATS : 3) ? 'different' : undefined;
}

/**
 * Compares the captures of a job, which are a list for each side. "again" repeats the job in a calmer way, and returns
 * nothing if that is not worth it.
 */
export async function compareJob([known, own], folder, again) {
  const steps = known.slice(0, own.length).map((capture, index) => ({ known: [capture], own: [own[index]] }));

  for (let round = 0; round < MOST_REPEATS && steps.some((step) => !decide(step)); round++) {
    const repeated = await again();
    if (!repeated) break;

    steps.forEach((step, index) => {
      const [a, b] = repeated.map((captures) => captures[index]);
      if (decide(step) || !a || !b) return;
      step.known.push(a);
      step.own.push(b);
    });
  }

  return steps.map((step) => {
    const [reference, engine] = [step.known[0], step.own[0]];
    const found = compareStates(reference, engine);
    if (decide(step) === 'same') return { step: reference.name, found: [], once: found, pixels: 0 };

    const pixels = comparePixels(reference.image, engine.image);
    if (pixels.count) found.push(`picture: ${pixels.note}`);
    keepFailure(path.join(folder, reference.name ?? ''), { reference, engine, picture: pixels.picture });
    return { step: reference.name, found, once: [], pixels: pixels.count };
  });
}

function keepFailure(name, { reference, engine, picture }) {
  const folder = path.join(work, 'failures', name.replace(/[^\w/.-]+/g, '-'));
  fs.mkdirSync(folder, { recursive: true });

  for (const [side, { state, image }] of Object.entries({ reference, engine })) {
    const { dom, text, ...rest } = state;
    fs.writeFileSync(path.join(folder, `${side}.txt`), [JSON.stringify(rest, null, 2), ...dom, '', ...text].join('\n'));
    fs.writeFileSync(path.join(folder, `${side}.png`), image);
  }
  if (picture) fs.writeFileSync(path.join(folder, 'difference.png'), picture);
}

const listFiles = (folder) =>
  fs
    .readdirSync(folder, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name !== '.DS_Store')
    .map((entry) => path.relative(folder, path.join(entry.parentPath, entry.name)).split(path.sep).join('/'));

/** The same addresses must exist, and the visitor's own files must arrive unchanged. */
export function compareFiles(reference, engine) {
  const ownFile = /^prism\/|^\.nojekyll$/;
  const nextFile = /^_next\/|\.txt$/;
  const [before, after] = [listFiles(reference), new Set(listFiles(engine))];
  const found = [];

  for (const file of before) {
    const same = () => fs.readFileSync(path.join(reference, file)).equals(fs.readFileSync(path.join(engine, file)));
    if (after.has(file)) {
      if (!file.endsWith('.html') && !same()) found.push(`file ${file} has other content`);
    } else if (!nextFile.test(file)) {
      found.push(`file ${file} is missing`);
    }
    after.delete(file);
  }
  for (const file of after) if (!ownFile.test(file)) found.push(`file ${file} is new`);

  return found;
}

/** All words in the components that could be the name of a class. */
const componentWords = new Set(
  listFiles(path.join(project, 'src'))
    .filter((file) => /\.tsx?$/.test(file))
    .flatMap((file) => fs.readFileSync(path.join(project, 'src', file), 'utf8').split(/[\s"'`]+/)),
);

const classNames = (selector) => [...selector.matchAll(/\.((?:\\.|[\w-])+)/g)].map(([, name]) => name.replace(/\\(.)/g, '$1'));

/** For each property, all its declarations in order. The order of equal ones has no effect, so they are sorted. */
function declarationsByProperty(styles) {
  const byProperty = {};
  for (const { place, selector, name, value } of styles) {
    const runs = (byProperty[name] ??= []);
    if (runs.at(-1)?.value !== value) runs.push({ value, places: [] });
    runs.at(-1).places.push(place + selector);
  }
  return Object.fromEntries(
    Object.entries(byProperty).map(([name, runs]) => [name, runs.flatMap(({ value, places }) => places.sort().map((place) => `${place} { ${name}: ${value} }`))]),
  );
}

/** Styles may only be missing or new if no component uses their class. The others must have the same order. */
export function compareStyles(reference, engine) {
  const canMatch = ({ place, selector }) => {
    const names = classNames(place + selector);
    return !names.length || names.some((name) => componentWords.has(name));
  };
  // Tailwind also writes a style for each of its class names that it finds in the site's own files, and the variables
  // for it. No element has these classes.
  const kept = [reference, engine].map((styles) => styles.filter(canMatch));
  const used = new Set(kept.flat().flatMap(({ value }) => value.match(/var\(--[\w-]+/g) ?? []));
  const isUsed = ({ name, value }) => {
    const variable = name.startsWith('--') ? name : value.match(/^@property (--[\w-]+)/)?.[1];
    return !variable || used.has(`var(${variable}`);
  };
  const [before, after] = kept.map((styles) => declarationsByProperty(styles.filter(isUsed)));
  const found = [];

  for (const name of new Set([...Object.keys(before), ...Object.keys(after)])) {
    const [a = [], b = []] = [before[name], after[name]];
    const missing = a.filter((line) => !b.includes(line));
    const added = b.filter((line) => !a.includes(line));
    found.push(...missing.map((line) => `style is missing: ${line}`), ...added.map((line) => `style is new: ${line}`));
    if (!missing.length && !added.length && a.join() !== b.join()) found.push(`styles for "${name}" have another order`);
  }
  return found;
}
