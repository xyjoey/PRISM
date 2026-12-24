const SECTION = /^custom\/sections\/([^/]+)\.[jt]sx$/;

/** Name of the component in a file such as "custom/sections/Map.tsx", which is what "component" says in a section. */
export const componentOf = (path: string): string | undefined => path.match(SECTION)?.[1];

/** Names of all components among the files of a project. */
export const listComponents = (paths: string[]): string[] => paths.flatMap((path) => componentOf(path) ?? []);
