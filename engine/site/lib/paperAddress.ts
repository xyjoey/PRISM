/** A short number that is the same for the same text, everywhere and always (FNV-1a). */
function hash(text: string): string {
  let number = 0x811c9dc5;
  for (const char of text) number = Math.imul(number ^ char.codePointAt(0)!, 0x01000193);
  return (number >>> 0).toString(36);
}

/** What stays of a citation key in an address. Dots go too, because "/smith.2024/" looks like a file. */
const plainPart = (key: string) =>
  key.normalize('NFD').replace(/\p{M}/gu, '').replace(/[^\w-]+/g, '-').replace(/^-+|-+$/g, '');

/** A name of its own for each paper, from the citation keys in the order of the file. */
export function paperIds(keys: Array<string | undefined>): string[] {
  const taken = new Set<string>();
  return keys.map((key, position) => {
    const wanted = key || `paper-${position + 1}`;
    let id = wanted;
    for (let number = 2; taken.has(id); number++) id = `${wanted}-${number}`;
    taken.add(id);
    return id;
  });
}

/**
 * The last part of the address of each paper's page, by citation key: "DBLP:conf/nips/Li24" becomes "DBLP-conf-nips-Li24".
 * If that is not clear enough, a number that belongs to the key follows, so the address stays when other papers come or go.
 */
export function paperAddresses(keys: string[]): Map<string, string> {
  // Some disks see no difference between capital and small letters
  const similar = new Map<string, string[]>();
  for (const key of keys) {
    const part = plainPart(key).toLowerCase();
    similar.set(part, [...(similar.get(part) ?? []), key]);
  }

  return new Map(keys.map((key) => {
    const part = plainPart(key);
    const rivals = similar.get(part.toLowerCase())!;
    const isExact = part === key && rivals.filter((other) => plainPart(other) === other).length === 1;
    const lettersLost = /[^\p{ASCII}]/u.test(key.normalize('NFD').replace(/\p{M}/gu, ''));
    const isClear = part !== '' && !lettersLost && (isExact || rivals.length === 1);
    return [key, isClear ? part : [part, hash(key)].filter(Boolean).join('-')];
  }));
}
