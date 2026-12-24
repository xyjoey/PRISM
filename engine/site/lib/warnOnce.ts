const printed = new Set<string>();

function print(message: string) {
  if (printed.has(message)) return;

  printed.add(message);
  console.warn(message);
}

let given = new Set<string>();
let tell = print;

/** Starts a new list of warnings. Without a listener they are printed, each one only the first time. */
export function startWarnings(listener: (message: string) => void = print) {
  given = new Set();
  tell = listener;
}

/** Files are read again for each page and language, but one warning about a mistake is enough. */
export function warnOnce(message: string) {
  if (given.has(message)) return;

  given.add(message);
  tell(message);
}
