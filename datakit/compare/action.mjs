import { compareFiles, CSVInputError } from './node.mjs';
import {
  ActionInputError,
  annotate,
  requireActionEnvironment,
  resolveCSV,
  resolveWorkspace,
  writeActionOutputs,
} from '../action-input.mjs';

const title = 'DataKit CSV Compare';

async function run(env) {
  requireActionEnvironment(env);
  if (!env.INPUT_KEY?.trim()) throw new ActionInputError('Provide a key column name.');
  const policy = (env['INPUT_FAIL-ON-CHANGE'] ?? 'false').trim().toLowerCase();
  if (policy !== 'true' && policy !== 'false') {
    throw new ActionInputError('fail-on-change must be true or false.');
  }

  const workspace = await resolveWorkspace(env);
  const before = await resolveCSV(workspace, env.INPUT_BEFORE, 'Before');
  const after = await resolveCSV(workspace, env.INPUT_AFTER, 'After');
  const { counts: { added, removed, modified, unchanged } } = await compareFiles(before, after, env.INPUT_KEY);

  const changed = added + removed + modified > 0;
  const outputs = { changed, added, removed, modified, unchanged };
  await writeActionOutputs(env.GITHUB_OUTPUT, outputs);

  const summary = `Rows added: ${added}, removed: ${removed}, modified: ${modified}, unchanged: ${unchanged}.`;
  if (changed && policy === 'true') {
    annotate('error', title, summary);
    process.exitCode = 1;
  } else {
    annotate('notice', title, summary);
  }
}

try {
  await run(process.env);
} catch (error) {
  const safe = error instanceof ActionInputError || error instanceof CSVInputError;
  annotate('error', title, safe ? error.message : 'CSV comparison could not complete.');
  process.exitCode = 1;
}
