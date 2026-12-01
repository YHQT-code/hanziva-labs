import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const cliEntry = process.env.CSV_JOIN_AUDIT_BIN ?? fileURLToPath(new URL('./cli.mjs', import.meta.url));
const actionEntry = fileURLToPath(new URL('./action.mjs', import.meta.url));
const keyPairs = JSON.stringify([
  { left: 'private-audit-region', right: 'market' },
  { left: 'id', right: 'ref' },
]);
const privateText = /private-audit-/;
const report = {
  format: 'hanziva-csv-join-audit/v1',
  rows: { left: 5, right: 6, leftBlank: 1, rightBlank: 1, leftUnmatched: 2, rightUnmatched: 2 },
  keys: { matched: 2, leftOnly: 1, rightOnly: 1, duplicateLeft: 1, duplicateRight: 1, manyToMany: 1 },
  projected: { inner: 7, left: 9, right: 9, full: 11 },
};

function makeWorkspace(t) {
  const root = mkdtempSync(join(tmpdir(), 'csv-join-audit-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const cwd = join(root, 'workspace');
  const outputPath = join(root, 'github-output.txt');
  mkdirSync(cwd);
  writeFileSync(join(cwd, 'left.csv'), [
    'private-audit-region,id,note',
    'US,private-audit-match,private-audit-value',
    'US,private-audit-match,two',
    'US,002,three',
    'EU,private-audit-match,four',
    'US,,five',
  ].join('\n'));
  writeFileSync(join(cwd, 'right.csv'), [
    'market,ref',
    'US,private-audit-match',
    'US,private-audit-match',
    'US,private-audit-match',
    'US,002',
    'EU,009',
    'US,',
  ].join('\n'));
  return { root, cwd, outputPath };
}

function run(entry, args, cwd, env = process.env) {
  const result = spawnSync(process.execPath, [entry, ...args], { encoding: 'utf8', cwd, env });
  assert.ifError(result.error);
  assert.equal(result.signal, null);
  return result;
}

function runCLI(cwd, options = [], right = 'right.csv', pairs = keyPairs) {
  return run(cliEntry, ['--left', 'left.csv', '--right', right, '--key-pairs', pairs, ...options], cwd);
}

function runAction({ cwd, outputPath }, inputs = {}) {
  writeFileSync(outputPath, '');
  const result = run(actionEntry, [], cwd, {
    ...process.env,
    GITHUB_WORKSPACE: cwd,
    GITHUB_OUTPUT: outputPath,
    INPUT_LEFT: 'left.csv',
    INPUT_RIGHT: 'right.csv',
    'INPUT_KEY-PAIRS': keyPairs,
    'INPUT_FAIL-ON-MANY-TO-MANY': 'false',
    'INPUT_MAX-INNER-ROWS': '',
    'INPUT_FAIL-ON-UNMATCHED-LEFT': 'false',
    ...inputs,
  });
  return { ...result, outputs: readFileSync(outputPath, 'utf8') };
}

test('CLI help runs without input files and documents its policy flags', () => {
  const result = run(cliEntry, ['--help']);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stderr, '');
  for (const flag of ['--key-pairs', '--fail-on-many-to-many', '--max-inner-rows', '--fail-on-unmatched-left']) {
    assert.ok(result.stdout.includes(flag), `Help omits ${flag}`);
  }
});

test('CLI returns the count-only report and accepts an inner-row projection equal to the limit', t => {
  const { cwd } = makeWorkspace(t);
  const result = runCLI(cwd, ['--max-inner-rows', '7']);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stderr, '');
  assert.deepEqual(JSON.parse(result.stdout), report);
});

test('CLI returns the same report when any enabled policy fails', t => {
  const { cwd } = makeWorkspace(t);
  for (const [options, diagnostic] of [
    [['--fail-on-many-to-many'], /many-to-many/i],
    [['--max-inner-rows', '0'], /inner/i],
    [['--fail-on-unmatched-left'], /unmatched/i],
  ]) {
    const result = runCLI(cwd, options);
    assert.equal(result.status, 1, result.stderr);
    assert.deepEqual(JSON.parse(result.stdout), report);
    assert.match(result.stderr, diagnostic);
    assert.doesNotMatch(result.stderr, privateText);
  }
});

test('CLI rejects malformed input, invalid encoding, and unrecognized options without logging values', t => {
  const { cwd } = makeWorkspace(t);
  writeFileSync(join(cwd, 'private-audit-malformed.csv'), 'market,ref\nUS,"private-audit-unclosed');
  writeFileSync(join(cwd, 'private-audit-encoding.csv'), Buffer.from([0xc3, 0x28]));

  for (const [options, right, pairs, diagnostic] of [
    [[], 'private-audit-malformed.csv', keyPairs, /csv/i],
    [[], 'private-audit-encoding.csv', keyPairs, /utf-8/i],
    [[], 'right.csv', '[private-audit-invalid', /key|json/i],
    [[], 'right.csv', '[{"left":"private-audit-unknown-column","right":"ref"}]', /column|key/i],
    [['--max-inner-rows', '9007199254740992'], 'right.csv', keyPairs, /inner/i],
    [['--private-audit-unknown-flag'], 'right.csv', keyPairs, /option|argument/i],
  ]) {
    const result = runCLI(cwd, options, right, pairs);
    assert.equal(result.status, 2, result.stderr);
    assert.equal(result.stdout, '');
    assert.match(result.stderr, diagnostic);
    assert.doesNotMatch(result.stderr, privateText);
  }
});

test('Action writes all metrics before applying the policy result', t => {
  const workspace = makeWorkspace(t);
  const guard = {
    'INPUT_FAIL-ON-MANY-TO-MANY': 'true',
    'INPUT_MAX-INNER-ROWS': '6',
    'INPUT_FAIL-ON-UNMATCHED-LEFT': 'true',
  };
  for (const [inputs, expectedStatus] of [[{ 'INPUT_MAX-INNER-ROWS': '7' }, 0], [guard, 1]]) {
    const result = runAction(workspace, inputs);
    assert.equal(result.status, expectedStatus, result.stdout + result.stderr);
    assert.deepEqual(result.outputs.trimEnd().split(/\r?\n/).sort(), [
      'full-rows=11', 'inner-rows=7', 'left-rows=9', 'left-unmatched-rows=2',
      'many-to-many-keys=1', `policy-passed=${expectedStatus === 0}`, 'right-rows=9', 'right-unmatched-rows=2',
    ]);
    assert.doesNotMatch(result.stdout + result.stderr, privateText);
    if (expectedStatus === 1) assert.match(result.stdout + result.stderr, /::error/);
  }
});

test('Action rejects invalid input and both lexical and symlink workspace escapes without outputs', t => {
  const workspace = makeWorkspace(t);
  const outside = join(workspace.root, 'private-audit-outside');
  mkdirSync(outside);
  writeFileSync(join(outside, 'right.csv'), 'market,ref\nUS,private-audit-outside-value');
  symlinkSync(outside, join(workspace.cwd, 'linked-directory'), 'junction');

  for (const [inputs, diagnostic] of [
    [{ INPUT_RIGHT: '../private-audit-outside/right.csv' }, /workspace/i],
    [{ INPUT_RIGHT: 'linked-directory/right.csv' }, /workspace/i],
    [{ 'INPUT_FAIL-ON-MANY-TO-MANY': 'private-audit-invalid-boolean' }, /many-to-many|boolean/i],
    [{ 'INPUT_KEY-PAIRS': '[private-audit-invalid' }, /key|json/i],
  ]) {
    const result = runAction(workspace, inputs);
    const logs = result.stdout + result.stderr;
    assert.notEqual(result.status, 0, logs);
    assert.equal(result.outputs, '');
    assert.match(logs, diagnostic);
    assert.doesNotMatch(logs, privateText);
  }
});
