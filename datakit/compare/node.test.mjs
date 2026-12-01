import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const cliEntry = fileURLToPath(new URL('./cli.mjs', import.meta.url));
const actionEntry = fileURLToPath(new URL('./action.mjs', import.meta.url));
const counts = { added: 1, removed: 1, modified: 1, unchanged: 1 };
const format = 'hanziva-csv-compare/v1';
const privateText = /00987|private-note|private-duplicate-key/;

function makeWorkspace(t) {
  const root = mkdtempSync(join(tmpdir(), 'csv-key-diff-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const cwd = join(root, 'workspace');
  const outputPath = join(root, 'github-output.txt');
  mkdirSync(cwd);
  writeFileSync(join(cwd, 'before.csv'), [
    'order_id,amount,note',
    '00987,009.50,private-note',
    '00042,8,Remove',
    '00007,4,Keep',
  ].join('\n'));
  writeFileSync(join(cwd, 'after.csv'), [
    'note,amount,order_id',
    'Keep,4,00007',
    'private-note,9.50,00987',
    'New,009.50,987',
  ].join('\n'));
  writeFileSync(join(cwd, 'duplicate.csv'), [
    'order_id,amount,note',
    'private-duplicate-key,9,First',
    'private-duplicate-key,10,Second',
  ].join('\n'));
  writeFileSync(join(cwd, 'invalid-encoding.csv'), Buffer.from([0xc3, 0x28]));
  writeFileSync(join(root, 'outside.csv'), 'order_id,amount,note\n123,4,private-note');
  return { cwd, outputPath };
}

function run(entry, args, cwd, env = process.env) {
  const result = spawnSync(process.execPath, [entry, ...args], { encoding: 'utf8', cwd, env });
  assert.ifError(result.error);
  assert.equal(result.signal, null);
  return result;
}

function runCLI(cwd, paths, options = []) {
  return run(cliEntry, ['--key', 'order_id', ...options, ...paths], cwd);
}

function runAction({ cwd, outputPath }, inputs = {}) {
  writeFileSync(outputPath, '');
  const result = run(actionEntry, [], cwd, {
    ...process.env,
    GITHUB_WORKSPACE: cwd,
    GITHUB_OUTPUT: outputPath,
    INPUT_BEFORE: 'before.csv',
    INPUT_AFTER: 'after.csv',
    INPUT_KEY: 'order_id',
    'INPUT_FAIL-ON-CHANGE': 'false',
    ...inputs,
  });
  return { ...result, outputs: readFileSync(outputPath, 'utf8') };
}

test('CLI emits counts by default and includes exact text keys and values only on request', t => {
  const { cwd } = makeWorkspace(t);
  const paths = ['before.csv', 'after.csv'];
  const summary = runCLI(cwd, paths);
  assert.equal(summary.status, 1);
  assert.equal(summary.stderr, '');
  assert.deepEqual(JSON.parse(summary.stdout), { format, counts });

  const detail = runCLI(cwd, paths, ['--include-rows']);
  assert.equal(detail.status, 1);
  assert.deepEqual(JSON.parse(detail.stdout), {
    format,
    counts,
    key_column: 'order_id',
    rows: [
      { key: '00007', status: 'unchanged', changes: [] },
      { key: '00987', status: 'modified', changes: [{ column: 'amount', before: '009.50', after: '9.50' }] },
      { key: '987', status: 'added', changes: [] },
      { key: '00042', status: 'removed', changes: [] },
    ],
  });
});

test('CLI distinguishes identical files from invalid inputs without emitting row contents', t => {
  const { cwd } = makeWorkspace(t);
  const identical = runCLI(cwd, ['before.csv', 'before.csv']);
  assert.equal(identical.status, 0);
  assert.deepEqual(JSON.parse(identical.stdout), {
    format,
    counts: { added: 0, removed: 0, modified: 0, unchanged: 3 },
  });

  for (const [filename, diagnostic] of [['duplicate.csv', /key/i], ['invalid-encoding.csv', /utf-8/i]]) {
    const failure = runCLI(cwd, ['before.csv', filename], ['--include-rows']);
    assert.equal(failure.status, 2);
    assert.equal(failure.stdout, '');
    assert.match(failure.stderr, diagnostic);
    assert.doesNotMatch(failure.stderr, privateText);
  }
});

test('Action emits five count outputs before applying the fail-on-change policy', t => {
  const workspace = makeWorkspace(t);
  for (const [policy, expectedStatus] of [['false', 0], ['true', 1]]) {
    const result = runAction(workspace, { 'INPUT_FAIL-ON-CHANGE': policy });
    assert.equal(result.status, expectedStatus);
    assert.deepEqual(result.outputs.trimEnd().split(/\r?\n/).sort(), [
      'added=1', 'changed=true', 'modified=1', 'removed=1', 'unchanged=1',
    ]);
    assert.doesNotMatch(result.stdout + result.stderr, privateText);
  }
});

test('Action rejects invalid CSV keys and workspace escapes without emitting any outputs', t => {
  const workspace = makeWorkspace(t);
  for (const [after, diagnostic] of [['duplicate.csv', /key/i], ['../outside.csv', /workspace/i]]) {
    const result = runAction(workspace, { INPUT_AFTER: after });
    assert.notEqual(result.status, 0);
    assert.equal(result.outputs, '');
    assert.match(result.stdout + result.stderr, diagnostic);
    assert.doesNotMatch(result.stdout + result.stderr, privateText);
  }
});
