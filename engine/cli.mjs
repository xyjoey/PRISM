#!/usr/bin/env node
import { existsSync } from 'node:fs';
import path from 'node:path';

const [major, minor] = process.versions.node.split('.').map(Number);
if (major < 22 || (major === 22 && minor < 18)) {
  console.error(`PRISM needs Node.js 22.18 or newer. This is ${process.versions.node}.`);
  process.exit(1);
}

const usage = `Commands:
  npm run builder  Edit the website in your browser, without code
  npm run dev      Preview the website while you edit it
  npm run check    Look for problems in the content
  npm run build    Write the finished website to out/
  npm start        Show the finished website
  npm run upgrade  Get the newest version of PRISM. Your content stays as it is
  npm run migrate -- <old folder or zip>   Make a PRISM 2 website from one of PRISM 1
  node engine/cli.mjs pack          Write the website and its content into one zip file
  node engine/cli.mjs open my.zip   Take the content out of such a zip file or folder
  node engine/cli.mjs help          Print this list. --help and -h do the same

Options, after two dashes, as in "npm run build -- --base my-repo":
  --port 4000      builder, dev, start: use another port
  --out my-site    build, start: use another folder. pack: another file, such as my-site.zip
                   migrate: the new folder
  --base my-repo   build, start: the website is in a subfolder, as on https://me.github.io/my-repo/
  --update my.zip  pack: only what is different from that website, with the steps to upload it
  --check          upgrade: only say what would change
  --to 2.1.0       upgrade: get this version
  --from my.zip    upgrade: take PRISM from a zip file or folder on this computer
  --version        Print the version of PRISM
  --no-check       build, pack: do not look for problems first
  --no-open        builder: only show the address
  --format json    check: print the problems for other programs`;

const oldSiteAdvice = 'This is a website of PRISM 1. "npm run migrate -- <its folder or zip>" makes a PRISM 2 website from it and takes over changes in the code as well.';

const { UserError } = await import('./node/user-error.ts');
const root = process.cwd();

// GitHub shows the problems next to the files
const formats = ['text', 'json', 'github'];
const defaultFormat = process.env.GITHUB_ACTIONS === 'true' ? 'github' : 'text';

const commands = {
  async builder({ port, 'no-open': noOpen }) {
    console.log('Preparing PRISM Builder ...');
    const { startBuilder } = await import('./builder/server/server.ts');
    const { url } = await startBuilder({ root, port, open: !noOpen });
    console.log(`\nPRISM Builder: ${url}\nIt changes the files in content/ and public/. Press Ctrl+C to stop.\n`);
  },

  async dev({ port }) {
    const { startDevServer } = await import('./node/dev.ts');
    const { url } = await startDevServer({ root, port });
    console.log(`\nPreview: ${url}\nIt follows your changes. Press Ctrl+C to stop.\n`);
  },

  /** Returns whether the website can be built. */
  async check({ format }) {
    const { runCheck } = await import('./node/check.ts');
    const { isOldSite } = await import('./node/migrate.ts');
    if (format === 'text' && isOldSite(root)) console.log(`${oldSiteAdvice}\n`);
    const { text, errors } = runCheck({ root, format });
    console.log(text);
    if (errors) process.exitCode = 1;

    return !errors;
  },

  async build({ out = 'out', base, format, 'no-check': skipCheck }) {
    const start = performance.now();
    if (!skipCheck && !(await commands.check({ format }))) return console.error('The website was not built.');

    const { buildEngine, siteBase, writeSite } = await import('./node/build.ts');
    const folder = path.resolve(root, out);
    const options = { root, out: folder, base: siteBase(root, base) };
    const pages = writeSite(await buildEngine(root), options).filter((file) => file.endsWith('index.html') && !file.startsWith('404'));
    const seconds = ((performance.now() - start) / 1000).toFixed(1);
    console.log(`Built ${pages.length} ${pages.length === 1 ? 'page' : 'pages'} into ${folder} in ${seconds} s`);
  },

  async pack({ update, out = update ? 'my-update.zip' : 'my-website.zip', base, format, 'no-check': skipCheck }) {
    if (!skipCheck && !(await commands.check({ format }))) return console.error('The website was not packed.');

    const { buildEngine, siteBase } = await import('./node/build.ts');
    const { writeBundle } = await import('./node/bundle.ts');
    const file = path.resolve(root, out);
    await writeBundle(await buildEngine(root), { root, out: file, update, base: siteBase(root, base) });
    console.log(`Written: ${file}`);
  },

  async open({ file }) {
    if (!file) throw new UserError('Say what to open, for example: node engine/cli.mjs open my-website.zip');

    const { openInto } = await import('./node/bundle.ts');
    const { backup, isOld } = await openInto(root, path.resolve(root, file));
    if (isOld) console.log(oldSiteAdvice);
    if (backup) console.log(`Your earlier content is in ${backup}/. Delete that folder when you do not need it.`);
  },

  async upgrade({ file, to = file, from, check }) {
    const { upgrade } = await import('./node/upgrade.ts');
    await upgrade({ root, to, from: from && path.resolve(root, from), dryRun: check });
  },

  async migrate({ file, out }) {
    if (!file) throw new UserError('Say where the old website is, for example: npm run migrate -- ../my-old-website');

    const { moveSite } = await import('./node/migrate.ts');
    const { text } = await moveSite({ from: path.resolve(root, file), out: out && path.resolve(root, out) });
    console.log(text);
  },

  async online({ out = '.prism/online' }) {
    const { writeOnline } = await import('./node/online.ts');
    console.log(`Written: ${await writeOnline(path.resolve(root, out))}`);
  },

  async serve({ out = 'out', base, port }) {
    const { siteBase } = await import('./node/build.ts');
    const { serve } = await import('./node/serve.ts');
    const folder = path.resolve(root, out);
    if (!existsSync(path.join(folder, 'index.html'))) throw new UserError(`There is no website in ${folder} yet. Run "npm run build" first.`);

    const { url } = await serve({ folder, base: siteBase(root, base), port });
    console.log(`Website: ${url}\nPress Ctrl+C to stop.`);
  },
};
commands.start = commands.serve;

/** Commands that know what to do with a word behind their name, and those that write to a place of choice */
const withWord = ['open', 'upgrade', 'migrate'];
const withOut = ['build', 'start', 'serve', 'pack', 'migrate'];

function checkWords(name, [first, ...others]) {
  const extra = withWord.includes(name) ? others[0] : first;
  if (extra === undefined) return;

  const advice = withOut.includes(name) ? `If it is the place for the result, write: --out ${extra}` : '"node engine/cli.mjs help" lists the options.';
  throw new UserError(`"${extra}" is one word too many for the command "${name}". ${advice}`);
}

/** npm takes options without the two dashes for its own, and only leaves a trace of them in the environment. */
function findLostOptions(options, words) {
  const { env } = process;
  if (!env.npm_lifecycle_event) return [];

  const lost = Object.entries(options).flatMap(([name, { type }]) => {
    // --no-check arrives as an empty "check"
    const isOff = name.startsWith('no-');
    const value = env[`npm_config_${name.replace(/^no-/, '')}`];
    if (value === undefined || isOff !== (value === '')) return [];
    return { name, value: type === 'boolean' ? '' : value };
  });

  // "--out my-site" arrives as "out" without a value, and "my-site" as one more word. Of two places, the new one is not there yet.
  const left = [...words];
  const open = lost.filter(({ value }) => value === 'true');
  const at = open[0]?.name === 'out' ? left.findLastIndex((word) => !existsSync(word)) : -1;
  for (const option of open) option.value = (open.length === 1 && left.splice(at, 1)[0]) || '...';

  const quote = (word) => (/\s/.test(word) ? `"${word}"` : word);
  return lost.length > 0 ? [...left.map(quote), ...lost.map(({ name, value }) => `--${name} ${quote(value)}`.trim())] : [];
}

const fileProblems = {
  EACCES: 'You may not read or change it. Allow it in the properties of the file or of its folder',
  EPERM: 'You may not change it, or another program has it open. Allow it in the properties of the file or of its folder, or close that program',
  EBUSY: 'Another program has it open. Close that program',
  EROFS: 'It is on a disk that can only be read. Use a folder on another disk',
  ENOSPC: 'The disk is full. Make some room',
};

function explain(error) {
  if (error instanceof UserError) return error.message;
  if (error.code?.startsWith('ERR_PARSE_ARGS')) return `${error.message}\n\n${usage}`;
  if (error.code === 'ERR_MODULE_NOT_FOUND' && error.message.startsWith('Cannot find package')) return 'Some packages are missing. Run "npm install" and try again.';

  if (error.code === 'EACCES' && error.syscall === 'listen') return `Port ${error.port} belongs to the system. Choose another one, for example: --port 4000`;
  if (Object.hasOwn(fileProblems, error.code ?? '')) {
    const place = [error.path, error.dest].filter(Boolean).join(' or ') || root;
    return `PRISM cannot use ${place}. ${fileProblems[error.code]}, and try again.`;
  }

  return `PRISM stopped because of an unexpected error. "npm run check" can tell whether the content is the reason.\n\n${error.stack}`;
}

try {
  const { parseArgs } = await import('node:util');
  const config = {
    allowPositionals: true,
    options: {
      port: { type: 'string', default: '3000' },
      to: { type: 'string' },
      from: { type: 'string' },
      check: { type: 'boolean' },
      version: { type: 'boolean' },
      help: { type: 'boolean', short: 'h' },
      out: { type: 'string' },
      base: { type: 'string' },
      update: { type: 'string' },
      format: { type: 'string', default: defaultFormat },
      'no-check': { type: 'boolean' },
      'no-open': { type: 'boolean' },
    },
  };
  const { values, positionals } = parseArgs(config);
  const [name, file] = positionals;
  const lost = findLostOptions(config.options, positionals.slice(1));
  if (lost.length > 0) throw new UserError(`Nothing was done, because npm needs two dashes in front of such options:\n  npm run ${process.env.npm_lifecycle_event} -- ${lost.join(' ')}`);

  const port = Number(values.port);
  if (!Number.isInteger(port) || port < 0 || port > 65535) throw new UserError(`"${values.port}" is not a port. Use a number, for example: --port 4000`);

  if (!formats.includes(values.format)) throw new UserError(`"${values.format}" is not a format. Use one of these: ${formats.join(', ')}`);

  if (values.help || name === 'help') {
    console.log(usage);
  } else if (values.version) {
    const { version } = await import('./version.ts');
    console.log(version);
  } else if (Object.hasOwn(commands, name ?? '')) {
    checkWords(name, positionals.slice(1));
    await commands[name]({ ...values, file, port });
  } else {
    console.log(usage);
    process.exitCode = name ? 1 : 0;
  }
} catch (error) {
  console.error(explain(error));
  process.exitCode = 1;
}
