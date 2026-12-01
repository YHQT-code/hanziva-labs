import {
  ActionInputError,
  annotate,
  resolveCSV,
  resolveWorkspace,
  writeActionOutputs,
} from '../action-input.mjs';
import {
  CSVInputError,
  auditFiles,
  evaluateJoinPolicy,
  parseKeyPairs,
  parseMaxInnerRows,
} from './node.mjs';

const title = 'DataKit CSV Join Audit';

function booleanInput(value, name) {
  const input = (value ?? 'false').trim().toLowerCase();
  if (input !== 'true' && input !== 'false') {
    throw new ActionInputError(`${name} must be true or false.`);
  }
  return input === 'true';
}

async function run(env) {
  const workspace = await resolveWorkspace(env);
  const pairs = parseKeyPairs(env['INPUT_KEY-PAIRS']);
  const policy = {
    failOnManyToMany: booleanInput(env['INPUT_FAIL-ON-MANY-TO-MANY'], 'fail-on-many-to-many'),
    maxInnerRows: parseMaxInnerRows(env['INPUT_MAX-INNER-ROWS']?.trim() || undefined),
    failOnUnmatchedLeft: booleanInput(env['INPUT_FAIL-ON-UNMATCHED-LEFT'], 'fail-on-unmatched-left'),
  };
  const left = await resolveCSV(workspace, env.INPUT_LEFT, 'Left');
  const right = await resolveCSV(workspace, env.INPUT_RIGHT, 'Right');
  const report = await auditFiles(left, right, pairs);
  const violations = evaluateJoinPolicy(report, policy);

  const { projected, keys, rows } = report;
  await writeActionOutputs(env.GITHUB_OUTPUT, {
    'inner-rows': projected.inner,
    'left-rows': projected.left,
    'right-rows': projected.right,
    'full-rows': projected.full,
    'many-to-many-keys': keys.manyToMany,
    'left-unmatched-rows': rows.leftUnmatched,
    'right-unmatched-rows': rows.rightUnmatched,
    'policy-passed': violations.length === 0,
  });

  annotate('notice', title,
    `Projected ${projected.inner} inner join rows, ${projected.left} left join rows, `
    + `${projected.right} right join rows, and ${projected.full} full outer join rows. `
    + `Found ${keys.manyToMany} many-to-many keys.`);
  if (violations.length > 0) {
    for (const violation of violations) annotate('error', title, violation);
    process.exitCode = 1;
  }
}

try {
  await run(process.env);
} catch (error) {
  const safe = error instanceof ActionInputError || error instanceof CSVInputError;
  annotate('error', title, safe ? error.message : 'CSV join audit could not complete.');
  process.exitCode = 1;
}
