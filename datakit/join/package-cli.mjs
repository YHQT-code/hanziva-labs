import { execFileSync } from 'node:child_process';
import { copyFile, mkdir, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';

const args = process.argv.slice(2);
if (args.length !== 1 || !args[0]) {
  console.error('Usage: node datakit/join/package-cli.mjs OUTPUT_DIRECTORY');
  process.exit(2);
}

const destination = resolve(args[0]);
const sourceRoot = new URL('../../', import.meta.url);
const packageFiles = [
  'LICENSE',
  'datakit/csv-node.mjs',
  'datakit/compare/parse.mjs',
  'datakit/join/node.mjs',
  'datakit/join/audit.mjs',
  'datakit/join/cli.mjs',
];
const staging = await mkdtemp(join(tmpdir(), 'hanziva-csv-join-audit-'));

try {
  for (const file of packageFiles) {
    const stagedFile = join(staging, file);
    await mkdir(dirname(stagedFile), { recursive: true });
    await copyFile(new URL(file, sourceRoot), stagedFile);
  }
  await copyFile(new URL('./cli-package.json', import.meta.url), join(staging, 'package.json'));
  await mkdir(destination, { recursive: true });

  const npm = process.platform === 'win32'
    ? [process.execPath, process.env.npm_execpath ?? join(dirname(process.execPath), 'node_modules', 'npm', 'bin', 'npm-cli.js')]
    : ['npm'];
  const [command, ...prefix] = npm;
  execFileSync(command, [...prefix, 'pack', '--ignore-scripts', '--pack-destination', destination], {
    cwd: staging,
    stdio: 'inherit',
  });
} finally {
  await rm(staging, { recursive: true, force: true });
}
