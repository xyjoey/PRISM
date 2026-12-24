/** Copies the text of an element, and tells whether that worked. Has to be called right after a click. */
export async function copyFrom(element: Element): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(element.textContent!.replace(/\n$/, ''));
    return true;
  } catch {
    // Browsers only offer the clipboard to sites with https. Selected text can at least be copied with the keyboard.
    getSelection()!.selectAllChildren(element);
    return document.execCommand('copy');
  }
}
