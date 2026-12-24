// Reads text of programs that do not say how they stored it.

/** Letters 128 to 255 in the zip files of Western Windows. Browsers do not know this encoding (code page 850). */
const WESTERN_NAMES =
  'ÇüéâäàåçêëèïîìÄÅÉæÆôöòûùÿÖÜø£Ø×ƒáíóúñÑªº¿®¬½¼¡«»░▒▓│┤ÁÂÀ©╣║╗╝¢¥┐└┴┬├─┼ãÃ╚╔╩╦╠═╬¤ðÐÊËÈıÍÎÏ┘┌█▄¦Ì▀ÓßÔÒõÕµþÞÚÛÙýÝ¯´\u00ad±‗¾¶§÷¸°¨·¹³²■\u00a0';

export function decodeStrictly(bytes: Uint8Array, encoding: string): string | undefined {
  try {
    return new TextDecoder(encoding, { fatal: true, ignoreBOM: true }).decode(bytes);
  } catch {
    return undefined;
  }
}

/** Chinese characters take two bytes or more, while accents in European words stand alone between plain letters. */
function isChinese(bytes: Uint8Array): boolean {
  if (decodeStrictly(bytes, 'gb18030') === undefined) return false;
  const groups = new TextDecoder('latin1').decode(bytes).match(/\P{ASCII}+/gu) ?? [];

  return groups.filter((group) => group.length === 1).length < groups.length / 2;
}

/** The text of a file, and whether it was stored as UTF-8. */
export function decodeText(bytes: Uint8Array): { text: string; isUtf8: boolean } {
  const [first, second] = bytes;
  const utf16 = first === 0xff && second === 0xfe ? 'utf-16le' : first === 0xfe && second === 0xff ? 'utf-16be' : undefined;
  if (utf16) return { text: new TextDecoder(utf16).decode(bytes), isUtf8: false };

  const text = decodeStrictly(bytes, 'utf-8');
  if (text !== undefined) return { text, isUtf8: true };

  return { text: new TextDecoder(isChinese(bytes) ? 'gb18030' : 'windows-1252').decode(bytes), isUtf8: false };
}

/** Reads the file names of one zip file, which are all stored in the same way. */
export function nameDecoder(names: Uint8Array[], isFromWindows: boolean): (name: Uint8Array) => string {
  // Windows would have marked UTF-8. Some Chinese names look like it by chance.
  if (!isFromWindows && names.every((name) => decodeStrictly(name, 'utf-8') !== undefined)) return (name) => new TextDecoder().decode(name);

  const all = new Uint8Array(names.flatMap((name) => [...name, 0]));
  if (isChinese(all)) return (name) => new TextDecoder('gb18030').decode(name);

  return (name) => Array.from(name, (byte) => (byte < 128 ? String.fromCharCode(byte) : WESTERN_NAMES[byte - 128])).join('');
}
