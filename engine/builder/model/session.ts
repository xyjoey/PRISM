import { createStore } from 'zustand/vanilla';
import { changedPaths, getFile, isText, withFile, withoutFiles, type Asset, type FileContent, type ProjectFiles } from './project.ts';
import { DisconnectedError, OutdatedError, type Snapshot, type Storage, type Stored } from './storage.ts';

/** A file that was changed here and by another program at the same time. */
export interface Clash {
  path: string;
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

/** The open project: its files with undo and redo, saved a moment after every change. */
export function createSession(storage: Storage, first: Snapshot, { delay = 700, now = Date.now }: SessionOptions = {}) {
  const store = createStore<SessionState>(() => ({ files: first.files, past: [], future: [], status: 'saved', clashes: [], updated: [], failed: [], legacy: first.legacy ?? [] }));
  let stored = first.files;
  let versions = first.versions;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let running: Promise<void> | undefined;
  let last = { merge: '', time: 0 };

  const { getState, setState } = store;
  const isClash = (path: string) => getState().clashes.some((clash) => clash.path === path);
  const unsaved = () => changedPaths(stored, getState().files).filter((path) => !isClash(path));

  const saveSoon = () => {
    clearTimeout(timer);
    if (unsaved().length === 0 && !running) return setState({ status: 'saved', failed: [] });
    if (getState().status !== 'disconnected') setState({ status: 'waiting' });
    timer = setTimeout(() => void save(), delay);
  };

  /** `merge` joins changes of the same kind that follow each other quickly, such as typing in one field. */
  const change = (label: string, files: ProjectFiles, merge = '') => {
    const { files: before, past } = getState();
    if (changedPaths(before, files).length === 0) return;

    const time = now();
    const joins = merge !== '' && merge === last.merge && time - last.time < MERGE_TIME && past.length > 0;
    last = { merge, time };
    setState({ files, past: joins ? past : [...past, { files: before, label }].slice(-MAX_STEPS), future: [] });
    saveSoon();
  };

  const undo = () => {
    const { files, past, future } = getState();
    const step = past.at(-1);
    if (!step) return undefined;
    last = { merge: '', time: 0 };
    setState({ files: step.files, past: past.slice(0, -1), future: [...future, { files, label: step.label }] });
    saveSoon();
    return step.label;
  };

  const redo = () => {
    const { files, past, future } = getState();
    const step = future.at(-1);
    if (!step) return undefined;
    last = { merge: '', time: 0 };
    setState({ files: step.files, future: future.slice(0, -1), past: [...past, { files, label: step.label }] });
    saveSoon();
    return step.label;
  };

  /** Takes over what another program wrote, in all steps too, so that undo never takes its work back. */
  const takeOver = (path: string, content: FileContent | undefined, version: string | undefined) => {
    const update = (files: ProjectFiles) => withFile(files, path, content);
    const updateSteps = (steps: Step[]) => steps.map((step) => ({ ...step, files: update(step.files) }));
    const { files, past, future, clashes, legacy } = getState();
    stored = update(stored);
    versions = { ...versions };
    if (version) versions[path] = version;
    else delete versions[path];
    setState({ files: update(files), past: updateSteps(past), future: updateSteps(future), clashes: clashes.filter((clash) => clash.path !== path), legacy: legacy.filter((other) => other !== path) });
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
    const theirs = version ? await storage.read(path) : undefined;
    const others = getState().clashes.filter((clash) => clash.path !== path);
    if (theirs === getFile(getState().files, path)) return takeOver(path, theirs, version);
    setState({ clashes: [...others, { path, theirs, version }] });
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
    const failed: string[] = [];
    let isConnected = true;
    /** Whether a deleted file has to wait, because what was in it is not yet on the disk under its new name */
    const isHeld = (path: string) => {
      const { files, clashes } = getState();
      if (getFile(files, path) !== undefined) return false;
      return isText(path) ? failed.some(isText) || clashes.length > 0 : Object.values(files.assets).includes(stored.assets[path]);
    };
    const next = () => unsaved().find((path) => !failed.includes(path) && !isHeld(path));
    for (let path = next(); isConnected && path !== undefined; path = next()) {
      try {
        await saveOne(path);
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

  const resolve = (path: string, choice: 'mine' | 'theirs') => {
    const clash = getState().clashes.find((other) => other.path === path);
    if (!clash) return;
    if (choice === 'theirs') {
      takeOver(path, clash.theirs, clash.version);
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

  return { store, change, undo, redo, save, refresh, resolve, convert, readOnly: first.readOnly ?? [], hasUnsaved: () => changedPaths(stored, getState().files).length > 0 };
}

export type Session = ReturnType<typeof createSession>;
