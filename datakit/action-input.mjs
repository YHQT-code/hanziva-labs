import { appendFile, realpath, stat } from 'node:fs/promises';
import { isAbsolute, relative, resolve, sep, win32 } from 'node:path';

export class ActionInputError extends Error {}

export function requireActionEnvironment(env) {
  if (!env.GITHUB_WORKSPACE || !env.GITHUB_OUTPUT) {
    throw new ActionInputError('GitHub Actions must provide GITHUB_WORKSPACE and GITHUB_OUTPUT.');
  }
}

export async function resolveWorkspace(env) {
  requireActionEnvironment(env);
  return realpath(env.GITHUB_WORKSPACE).catch(() => {
    throw new ActionInputError('GitHub workspace could not be resolved.');
  });
}

function insideWorkspace(workspace, path) {
  const segment = relative(workspace, path);
  return segment !== '' && segment !== '..' && !segment.startsWith(`..${sep}`)
    && !isAbsolute(segment);
}

export async function resolveCSV(workspace, path, label) {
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

export function annotate(level, title, message) {
  // Escape the workflow command message before writing to runner stdout.
  const escaped = message.slice(0, 1000).replaceAll('%', '%25')
    .replaceAll('\r', '%0D').replaceAll('\n', '%0A')
    .replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu, character =>
      `\\u{${character.codePointAt(0).toString(16)}}`);
  process.stdout.write(`::${level} title=${title}::${escaped}\n`);
}

export function writeActionOutputs(destination, outputs) {
  return appendFile(destination, Object.entries(outputs)
    .map(([key, value]) => `${key}=${value}\n`).join(''), 'utf8');
}
