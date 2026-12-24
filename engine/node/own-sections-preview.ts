// The owner's components while they are being written. One that has a mistake shows it in its place on the page.
import path from 'node:path';
import type { ViteDevServer } from 'vite';
import type { generate as Generate } from '../site/render.tsx';
import { explainOwnError, listSections, ownSections, ownSectionsPlugin, SECTION_LIST } from './own-sections.ts';
import { UserError } from './user-error.ts';

type Render = typeof import('../site/render.tsx');
type Problems = Record<string, string>;

export function previewOwnSections(root: string) {
  /** Components that cannot even be loaded. They are left out, because they would stop all others. */
  let broken: Problems = {};
  let list = listSections(root);
  let checked: Promise<void> | undefined;
  const told = new Set<string>();

  const tell = (text: string) => {
    if (!told.has(text)) console.log(text);
    told.add(text);
  };

  async function check(server: ViteDevServer) {
    const next: Problems = {};
    const { logger } = server.environments.ssr;
    const print = logger.error;
    // Vite would print every mistake with a long list of its own functions
    logger.error = () => {};
    for (const [name, file] of ownSections(root)) {
      try {
        const module = await server.ssrLoadModule(path.join(root, file), { fixStacktrace: true });
        if (module.default === undefined) next[name] = `${file}: The file has no component to show, so write "export default" in front of its function.`;
      } catch (error) {
        next[name] = explainOwnError(root, error)?.text ?? `${file}: ${(error as Error).message}`;
      }
      if (next[name]) tell(next[name]);
    }
    logger.error = print;
    broken = next;
    const newList = listSections(root, (name) => Object.hasOwn(broken, name));
    if (newList === list) return;

    list = newList;
    for (const { moduleGraph } of Object.values(server.environments)) {
      const module = moduleGraph.getModuleById(SECTION_LIST);
      if (module) moduleGraph.invalidateModule(module);
    }
  }

  return {
    plugin: ownSectionsPlugin(root, () => list),

    /** To be called when something in custom/ or in the content has changed. */
    forget() {
      checked = undefined;
      told.clear();
    },

    /** Draws the pages, with a message in the place of each component that fails. */
    async draw(server: ViteDevServer, load: () => Promise<Render>, ...[files, assets, options]: Parameters<typeof Generate>) {
      await (checked ??= check(server));
      const { generate, takeUnfinished } = await load();
      const problems = { ...broken };
      for (;;) {
        try {
          return generate(files, assets, { ...options, problems });
        } catch (error) {
          server.ssrFixStacktrace(error as Error);
          const problem = explainOwnError(root, error, takeUnfinished());
          if (problem && !problem.component) throw Object.assign(new UserError(problem.text), { stack: '' });
          if (!problem?.component || problems[problem.component]) throw error;
          problems[problem.component] = problem.text;
          tell(problem.text);
        }
      }
    },
  };
}
