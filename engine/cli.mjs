#!/usr/bin/env node
import path from 'node:path';

const [major, minor] = process.versions.node.split('.').map(Number);
if (major < 22 || (major === 22 && minor < 18)) {
  console.error(`PRISM needs Node.js 22.18 or newer. This is ${process.versions.node}.`);
  process.exit(1);
}

const usage = `Commands:
  npm run dev      Preview the website while you edit it
  npm run check    Look for problems in the content
  npm run build    Write the finished website to out/
  npm start        Show the finished website

Options, after two dashes, as in "npm run build -- --base my-repo":
  --port 4000      dev, start: use another port
  --out my-site    build, start: use another folder
  --base my-repo   build, start: the website is in a subfolder, as on https://me.github.io/my-repo/
  --no-check       build: do not look for problems first
  --format json    check: print the problems for other programs`;

const { UserError } = await import('./node/user-error.ts');
const root = process.cwd();

// GitHub shows the problems next to the files
const defaultFormat = process.env.GITHUB_ACTIONS === 'true' ? 'github' : 'text';

const commands = {
  async dev({ port }) {
    const { startDevServer } = await import('./node/dev.ts');
    const { url } = await startDevServer({ root, port });
    console.log(`\nPreview: ${url}\nIt follows your changes. Press Ctrl+C to stop.\n`);
  },

  /** Returns whether the website can be built. */
  async check({ format }) {
    const { runCheck } = await import('./node/check.ts');
    const { text, errors } = runCheck({ root, format });
    console.log(text);
    if (errors) process.exitCode = 1;

    return !errors;
  },

  async build({ out, base, format, 'no-check': skipCheck }) {
    const start = performance.now();
    if (!skipCheck && !(await commands.check({ format }))) return console.error('The website was not built.');

    const { buildEngine, siteBase, writeSite } = await import('./node/build.ts');
    const folder = path.resolve(root, out);
    const options = { root, out: folder, base: siteBase(root, base) };
    const pages = writeSite(await buildEngine(), options).filter((file) => file.endsWith('.html') && !file.startsWith('404'));
    const seconds = ((performance.now() - start) / 1000).toFixed(1);
    console.log(`Built ${pages.length} ${pages.length === 1 ? 'page' : 'pages'} into ${folder} in ${seconds} s`);
  },

  async serve({ out, base, port }) {
    const { siteBase } = await import('./node/build.ts');
    const { serve } = await import('./node/serve.ts');
    const { existsSync } = await import('node:fs');
    const folder = path.resolve(root, out);
    if (!existsSync(path.join(folder, 'index.html'))) throw new UserError(`There is no website in ${folder} yet. Run "npm run build" first.`);

    const { url } = await serve({ folder, base: siteBase(root, base), port });
    console.log(`Website: ${url}\nPress Ctrl+C to stop.`);
  },
};

function explain(error) {
  if (error instanceof UserError) return error.message;
  if (error.code?.startsWith('ERR_PARSE_ARGS')) return `${error.message}\n\n${usage}`;
  if (error.code === 'ERR_MODULE_NOT_FOUND' && error.message.startsWith('Cannot find package')) return 'Some packages are missing. Run "npm install" and try again.';

  return `PRISM stopped because of an unexpected error. "npm run check" can tell whether the content is the reason.\n\n${error.stack}`;
}

try {
  const { parseArgs } = await import('node:util');
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      port: { type: 'string', default: '3000' },
      out: { type: 'string', default: 'out' },
      base: { type: 'string' },
      format: { type: 'string', default: defaultFormat },
      'no-check': { type: 'boolean' },
    },
  });
  const [name] = positionals;
  const port = Number(values.port);
  if (!Number.isInteger(port) || port < 0 || port > 65535) throw new UserError(`"${values.port}" is not a port. Use a number, for example: --port 4000`);

  if (Object.hasOwn(commands, name ?? '')) {
    await commands[name]({ ...values, port });
  } else {
    console.log(usage);
    process.exitCode = name ? 1 : 0;
  }
} catch (error) {
  console.error(explain(error));
  process.exitCode = 1;
}
