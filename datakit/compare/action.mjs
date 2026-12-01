import { appendFile, realpath, stat } from 'node:fs/promises';
import { isAbsolute, relative, resolve, sep, win32 } from 'node:path';
import { compareFiles, CSVInputError } from './node.mjs';

class ActionInputError extends Error {}

function insideWorkspace(workspace, path) {
  const segment = relative(workspace, path);
  return segment !== '' && segment !== '..' && !segment.startsWith(`..${sep}`)
    && !isAbsolute(segment);
}

async function resolveCSV(workspace, path, label) {
  if (!path || isAbsolute(path) || win32.isAbsolute(path) || /^[a-z]:/i.test(path)) {
    throw new ActionInputError(`${label} must be a workspace-relative CSV path.`);
  }

  const candidate = resolve(workspace, path);
  if (!insideWorkspace(workspace, candidate)) {
    throw new ActionInputError(`${label} must name a file within the workspace.`);
  }

  const canonical = await realpath(candidate).catch(() => {
    throw new ActionInputError(`${label} CSV could not be resolved within the workspace.`);
  });
  if (!insideWorkspace(workspace, canonical)) {
    throw new ActionInputError(`${label} CSV resolves outside the workspace.`);
  }
  const file = await stat(canonical).catch(() => {
    throw new ActionInputError(`${label} CSV could not be inspected within the workspace.`);
  });
  if (!file.isFile()) throw new ActionInputError(`${label} CSV must be a regular file.`);
  return canonical;
}

function annotate(level, message) {
  // Escape the workflow command message before writing to runner stdout.
  const escaped = message.slice(0, 1000).replaceAll('%', '%25')
    .replaceAll('\r', '%0D').replaceAll('\n', '%0A')
    .replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu, character =>
      `\\u{${character.codePointAt(0).toString(16)}}`);
  process.stdout.write(`::${level} title=DataKit CSV Compare::${escaped}\n`);
}

async function run(env) {
  if (!env.GITHUB_WORKSPACE || !env.GITHUB_OUTPUT) {
    throw new ActionInputError('GitHub Actions must provide GITHUB_WORKSPACE and GITHUB_OUTPUT.');
  }
  if (!env.INPUT_KEY?.trim()) throw new ActionInputError('Provide a key column name.');
  const policy = (env['INPUT_FAIL-ON-CHANGE'] ?? 'false').trim().toLowerCase();
  if (policy !== 'true' && policy !== 'false') {
    throw new ActionInputError('fail-on-change must be true or false.');
  }

  const workspace = await realpath(env.GITHUB_WORKSPACE).catch(() => {
    throw new ActionInputError('GitHub workspace could not be resolved.');
  });
  const before = await resolveCSV(workspace, env.INPUT_BEFORE, 'Before');
  const after = await resolveCSV(workspace, env.INPUT_AFTER, 'After');
  const { counts: { added, removed, modified, unchanged } } = await compareFiles(before, after, env.INPUT_KEY);

  const changed = added + removed + modified > 0;
  const outputs = { changed, added, removed, modified, unchanged };
  await appendFile(env.GITHUB_OUTPUT, Object.entries(outputs)
    .map(([key, value]) => `${key}=${value}\n`).join(''), 'utf8');

  const summary = `Rows added: ${added}, removed: ${removed}, modified: ${modified}, unchanged: ${unchanged}.`;
  if (changed && policy === 'true') {
    annotate('error', summary);
    process.exitCode = 1;
  } else {
    annotate('notice', summary);
  }
}

try {
  await run(process.env);
} catch (error) {
  const safe = error instanceof ActionInputError || error instanceof CSVInputError;
  annotate('error', safe ? error.message : 'CSV comparison could not complete.');
  process.exitCode = 1;
}
