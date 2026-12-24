import { createStore } from 'zustand/vanilla';
import { changedPaths, getFile, isText, withFile, withoutFiles, type Asset, type FileContent, type ProjectFiles } from './project.ts';
import { DisconnectedError, OutdatedError, type Snapshot, type Storage, type Stored } from './storage.ts';
import { changeBetween, withBoth, type TextChange } from './text-change.ts';

/** A file that was changed here and by another program at the same time. */
export interface Clash {
  path: string;
  /** What the file held before both changes */
  before: FileContent | undefined;
  /** What the other program wrote, or nothing if it deleted the file */
  theirs: FileContent | undefined;
  version?: string;
}

interface Step {
  files: ProjectFiles;
  /** What was done after this state */
  label: string;
}

export type SaveStatus = 'saved' | 'waiting' | 'saving' | 'failed' | 'disconnected';

export interface SessionState {
  files: ProjectFiles;
  past: Step[];
  future: Step[];
  status: SaveStatus;
  clashes: Clash[];
  /** Files that another program changed, and that are up to date here again */
  updated: string[];
  /** Files that could not be written the last time */
  failed: string[];
  /** Texts in an old encoding */
  legacy: string[];
}

interface SessionOptions {
  /** Pause after the last change before it is saved, in milliseconds */
  delay?: number;
  now?: () => number;
}

const MERGE_TIME = 1500;
const MAX_STEPS = 200;
/** After this many letters, the end of a word ends the step, so that undo takes back a few words */
const STEP_LENGTH = 24;
const STEP_TIME = 5000;

/** What was typed since the step began */
interface Typing {
  merge: string;
  /** Time of the last change */
  time: number;
  start: number;
  letters: number;
  last?: TextChange;
}

const NOTHING: Typing = { merge: '', time: 0, start: 0, letters: 0 };

/** The change of a text, if that is all that has changed */
function textChange(before: ProjectFiles, files: ProjectFiles, paths: string[]): TextChange | undefined {
  const [from, to] = [before, files].map((all) => getFile(all, paths[0]));
  return paths.length === 1 && typeof from === 'string' && typeof to === 'string' ? changeBetween(from, to) : undefined;
}

/** Letters that were typed. The name of the owner can stand in two places, and then the change reaches from one to the other. */
const lettersIn = ({ removed, added }: TextChange) => (removed > 0 && added !== '' ? Math.abs(added.length - removed) + 1 : removed + added.length);

/** Whether somebody goes on writing or deleting at the same place, in the same few words. */
function goesOn({ last, letters, start }: Typing, next: TextChange | undefined, time: number): boolean {
  if (!last || !next) return true;
  if (next.removed === 0 && /[\r\n]/.test(next.added)) return false;
  const [wasAdded, isAdded] = [last, next].map(({ removed, added }) => (removed > 0 && added === '' ? false : removed === 0 ? true : undefined));
  if (wasAdded !== undefined && isAdded !== undefined) {
    if (wasAdded !== isAdded) return false;
    const end = last.start + last.added.length;
    // The place of a letter next to the same letter is not clear
    if (Math.abs(isAdded ? next.start - end : next.start + next.removed - last.start) > next.removed + next.added.length) return false;
  }
  const isWord = /[\s\p{P}]$/u.test(last.added) || (last.removed === 0 && last.added.length > 1) || (wasAdded === false && next.removed > 1);
  return !(isWord && (letters >= STEP_LENGTH || time - start >= STEP_TIME)) && letters < STEP_LENGTH * 3;
}

/** What a step holds after another program has made `after` out of `before`: the changes of both, or only the other one if they are in the same place. */
function follow(path: string, before: FileContent | undefined, own: FileContent | undefined, after: FileContent | undefined): FileContent | undefined {
  // A picture that is no longer on the disk cannot come back
  if (own === before || !isText(path)) return after;
  if (before === after) return own;
  return typeof before === 'string' && typeof own === 'string' && typeof after === 'string' ? withBoth(before, own, after) ?? after : after;
}

/** The open project: its files with undo and redo, saved a moment after every change. */
export function createSession(storage: Storage, first: Snapshot, { delay = 700, now = Date.now }: SessionOptions = {}) {
  const store = createStore<SessionState>(() => ({ files: first.files, past: [], future: [], status: 'saved', clashes: [], updated: [], failed: [], legacy: first.legacy ?? [] }));
  let stored = first.files;
  let versions = first.versions;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let running: Promise<void> | undefined;
  let typing = NOTHING;

  const { getState, setState } = store;
  const isClash = (path: string) => getState().clashes.some((clash) => clash.path === path);
  const unsaved = () => changedPaths(stored, getState().files).filter((path) => !isClash(path));
  const hasUnsaved = () => changedPaths(stored, getState().files).length > 0;

  const saveSoon = () => {
    clearTimeout(timer);
    if (unsaved().length === 0 && !running) return setState({ status: 'saved', failed: [] });
    if (getState().status !== 'disconnected') setState({ status: 'waiting' });
    timer = setTimeout(() => void save(), delay);
  };

  /** `merge` joins changes of the same kind that follow each other quickly, such as typing in one field. */
  const change = (label: string, files: ProjectFiles, merge = '') => {
    const { files: before, past } = getState();
    const paths = changedPaths(before, files);
    if (paths.length === 0) return;

    const time = now();
    const next = textChange(before, files, paths);
    const joins = merge !== '' && merge === typing.merge && time - typing.time < MERGE_TIME && past.length > 0 && goesOn(typing, next, time);
    const { start, letters } = joins ? typing : { start: time, letters: 0 };
    typing = { merge, time, start, letters: letters + (next ? lettersIn(next) : 0), last: next };
    setState({ files, past: joins ? past : [...past, { files: before, label }].slice(-MAX_STEPS), future: [] });
    saveSoon();
  };

  /** What comes next is a step of its own, whatever was typed before. */
  const endStep = () => void (typing = NOTHING);

  const undo = () => {
    const { files, past, future } = getState();
    const step = past.at(-1);
    if (!step) return undefined;
    typing = NOTHING;
    setState({ files: step.files, past: past.slice(0, -1), future: [...future, { files, label: step.label }] });
    saveSoon();
    return step.label;
  };

  const redo = () => {
    const { files, past, future } = getState();
    const step = future.at(-1);
    if (!step) return undefined;
    typing = NOTHING;
    setState({ files: step.files, future: future.slice(0, -1), past: [...past, { files, label: step.label }] });
    saveSoon();
    return step.label;
  };

  /**
   * Takes over what another program wrote, in all steps too, so that undo never takes its work back. `next` is what is in
   * the open project from now on, if that is more than what is in the file.
   */
  const takeOver = (path: string, content: FileContent | undefined, version: string | undefined, next = content) => {
    const { files, past, future, clashes, legacy } = getState();
    const now = withFile(files, path, next);
    // From the last step to the first one, because each differs only a little from the one behind it
    const updateSteps = (steps: Step[]) => {
      const updated: Step[] = [];
      let [before, after, behind] = [getFile(files, path), next, now];
      for (const step of steps.toReversed()) {
        const own = getFile(step.files, path);
        after = follow(path, before, own, after);
        const moved = { ...step, files: withFile(step.files, path, after) };
        // Nothing may be left of a step that changed the same lines
        if (own === before || changedPaths(moved.files, behind).length > 0) {
          updated.unshift(moved);
          behind = moved.files;
        }
        before = own;
      }
      return updated;
    };

    stored = withFile(stored, path, content);
    versions = { ...versions };
    if (version) versions[path] = version;
    else delete versions[path];
    const steps = updateSteps(past);
    // The next letter must not become a part of an older step
    if (steps.length < past.length) typing = NOTHING;
    setState({ files: now, past: steps, future: updateSteps(future), clashes: clashes.filter((clash) => clash.path !== path), legacy: legacy.filter((other) => other !== path) });
  };

  /** A file that can be seen at another address now, in all steps too. */
  const replaceAsset = (before: Asset, after: Asset) => {
    const update = (files: ProjectFiles) => Object.keys(files.assets).filter((path) => files.assets[path] === before).reduce((all, path) => withFile(all, path, after), files);
    const updateSteps = (steps: Step[]) => steps.map((step) => ({ ...step, files: update(step.files) }));
    const { files, past, future } = getState();
    stored = update(stored);
    setState({ files: update(files), past: updateSteps(past), future: updateSteps(future) });
  };

  const findClash = async (path: string) => {
    const version = (await storage.versions())[path];
    // Nobody has changed it, and it was refused all the same. Asking would not help.
    if (version === versions[path]) throw new Error(`${path} cannot be written`);
    const theirs = version ? await storage.read(path) : undefined;
    const others = getState().clashes.filter((clash) => clash.path !== path);
    if (theirs === getFile(getState().files, path)) return takeOver(path, theirs, version);
    setState({ clashes: [...others, { path, before: getFile(stored, path), theirs, version }] });
  };

  /** The name that a picture or other file has on the disk, if it got another one here */
  const oldNameOf = (content: FileContent | undefined) =>
    Object.keys(stored.assets).find((path) => stored.assets[path] === content && getState().files.assets[path] !== content);

  const saveOne = async (path: string) => {
    const content = getFile(getState().files, path);
    const from = oldNameOf(content);
    try {
      let saved: Stored | undefined;
      if (content === undefined) await storage.remove(path, versions[path]);
      else if (from) saved = await storage.move(from, path, content as Asset, versions[path]);
      else saved = await storage.write(path, content, versions[path]);

      const next = { ...versions };
      if (from) delete next[from];
      if (saved) next[path] = saved.version;
      else delete next[path];
      versions = next;
      stored = withFile(from ? withFile(stored, from, undefined) : stored, path, content);
      if (saved?.asset) replaceAsset(content as Asset, saved.asset);
      setState({ legacy: getState().legacy.filter((other) => other !== path) });
    } catch (error) {
      if (!(error instanceof OutdatedError)) throw error;
      await findClash(path);
    }
  };

  const saveAll = async () => {
    setState({ status: 'saving' });
    let failed: string[] = [];
    let isConnected = true;
    // Many disks have one place for "Talk.md" and "talk.md", so one has to go before the other can come
    const isRival = (path: string) => (other: string) => other !== path && other.toLowerCase() === path.toLowerCase();
    /** Whether a deleted file has to wait, because what was in it is not yet on the disk under its new name */
    const isHeld = (path: string) => {
      const { files, clashes } = getState();
      if (getFile(files, path) !== undefined) return false;
      return isText(path) ? failed.some((other) => isText(other) && !isRival(path)(other)) || clashes.length > 0 : Object.values(files.assets).includes(stored.assets[path]);
    };
    const next = () => unsaved().find((path) => !failed.includes(path) && !isHeld(path));
    for (let path = next(); isConnected && path !== undefined; path = next()) {
      try {
        await saveOne(path);
        failed = failed.filter((other) => !isRival(path)(other));
      } catch (error) {
        if (error instanceof DisconnectedError) isConnected = false;
        else failed.push(path);
      }
    }
    const isDone = isConnected && failed.length === 0;
    setState({ status: isDone ? 'saved' : isConnected ? 'failed' : 'disconnected', failed });
    if (isDone) return;
    clearTimeout(timer);
    timer = setTimeout(() => void save(), 5000);
  };

  /** Saves everything now. */
  const save = async () => {
    clearTimeout(timer);
    running ??= saveAll().finally(() => (running = undefined));
    await running;
  };

  /** Copies everything as it is now, where there is a place for that. Returns the name of the folder. */
  const keep = async () => {
    if (!storage.keep) return undefined;
    await save();
    if (hasUnsaved()) throw new Error('Not everything is saved');
    return storage.keep();
  };

  /** Looks for files that another program has changed. */
  const refresh = async () => {
    if (running) return;
    const before = versions;
    const current = await storage.versions();
    if (running || before !== versions) return;

    const changed = [...new Set([...Object.keys(before), ...Object.keys(current)])].filter((path) => before[path] !== current[path]);
    const updated: string[] = [];
    for (const path of changed) {
      const mine = getFile(getState().files, path);
      const clash = getState().clashes.find((other) => other.path === path);
      if (clash && clash.version === current[path]) continue;
      if (mine !== getFile(stored, path)) {
        await findClash(path);
        continue;
      }
      takeOver(path, current[path] ? await storage.read(path) : undefined, current[path]);
      updated.push(path);
    }
    if (updated.length > 0) setState({ updated });
    if (getState().status === 'disconnected') saveSoon();
  };

  /** `both` is a text with the changes of the two. */
  const resolve = (path: string, choice: 'mine' | 'theirs' | { both: string }) => {
    const clash = getState().clashes.find((other) => other.path === path);
    if (!clash) return;
    if (choice !== 'mine') {
      takeOver(path, clash.theirs, clash.version, typeof choice === 'object' ? choice.both : clash.theirs);
      return saveSoon();
    }

    versions = { ...versions };
    if (clash.version) versions[path] = clash.version;
    else delete versions[path];
    stored = withFile(stored, path, clash.theirs);
    setState({ clashes: getState().clashes.filter((other) => other !== clash) });
    saveSoon();
  };

  /** Writes texts in an old encoding again, so that the website can read them. */
  const convert = () => {
    stored = withoutFiles(stored, getState().legacy);
    saveSoon();
  };

  return { store, change, endStep, undo, redo, save, keep, refresh, resolve, convert, readOnly: first.readOnly ?? [], hasUnsaved };
}

export type Session = ReturnType<typeof createSession>;
