/** Why an edit was refused. The codes are stable: the Builder turns them into messages. */
export type EditRefusal =
  /** The file cannot be parsed as it is. */
  | 'unreadable'
  /** The wanted data holds something that the format cannot store. */
  | 'unsupported-value'
  /** The file is valid, but written in a way that cannot be edited piece by piece. */
  | 'unusual-layout'
  /** The edited text did not read back as the wanted data. */
  | 'check-failed'
  /** The entry, field or block does not exist. */
  | 'not-found'
  /** A name fits several entries or fields; use the position instead. */
  | 'ambiguous'
  /** Another entry already uses this key. */
  | 'duplicate-key'
  /** The key, type or field name has characters that are not allowed. */
  | 'invalid-name'
  /** The braces of a value do not match. */
  | 'unbalanced-value'
  /** An entry would come before the @string that it uses. */
  | 'string-order'
  /** Blocks would run into each other. */
  | 'blocks-merge';

export type EditResult = { ok: true; text: string } | { ok: false; reason: EditRefusal; detail?: string };

export class Refusal extends Error {
  readonly reason: EditRefusal;
  readonly detail?: string;

  constructor(reason: EditRefusal, detail?: string) {
    super(detail ? `${reason}: ${detail}` : reason);
    this.reason = reason;
    this.detail = detail;
  }
}

export function attempt(edit: () => string): EditResult {
  try {
    return { ok: true, text: edit() };
  } catch (error) {
    if (!(error instanceof Refusal)) throw error;
    return { ok: false, reason: error.reason, ...(error.detail && { detail: error.detail }) };
  }
}
