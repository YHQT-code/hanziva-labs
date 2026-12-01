#!/usr/bin/env node
import { realpathSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import {
  auditFiles, CSVInputError, evaluateJoinPolicy, parseKeyPairs, parseMaxInnerRows,
} from './node.mjs';

const help = `Project the row counts of joining two UTF-8 CSV files.

Usage
  csv-join-audit --left FILE --right FILE --key-pairs JSON
    [--fail-on-many-to-many] [--max-inner-rows NUMBER] [--fail-on-unmatched-left]
  csv-join-audit --help
  csv-join-audit --version

Pass one to three pairs of column names as a JSON array.
Example: --key-pairs '[{"left":"order_id","right":"order_ref"}]'

The JSON report contains counts only. Each file may be up to 2 MiB.
Exit codes are 0 when the audit passes, 1 when a policy fails (with the JSON
report on stdout), and 2 for invalid usage, input, or an output error.
`;

function diagnose(message, stderr) {
  try {
    stderr(`csv-join-audit: ${message}\n`);
  } catch {
    // A closed diagnostic stream must not change the exit status.
  }
}

function emit(text, stdout, stderr) {
  try {
    stdout(text);
    return 0;
  } catch {
    diagnose('Unable to write output.', stderr);
    return 2;
  }
}

export async function runCli(args, {
  stdout = text => writeFileSync(1, text),
  stderr = text => writeFileSync(2, text),
} = {}) {
  let options;
  try {
    options = parseArgs({
      args,
      options: {
        left: { type: 'string' },
        right: { type: 'string' },
        'key-pairs': { type: 'string' },
        'fail-on-many-to-many': { type: 'boolean' },
        'max-inner-rows': { type: 'string' },
        'fail-on-unmatched-left': { type: 'boolean' },
        help: { type: 'boolean', short: 'h' },
        version: { type: 'boolean' },
      },
      tokens: true,
    });
  } catch {
    diagnose('Invalid command-line options. Use --help for usage.', stderr);
    return 2;
  }

  const { values, tokens } = options;
  const specified = tokens.filter(token => token.kind === 'option').map(token => token.name);
  if (specified.length !== new Set(specified).size) {
    diagnose('Specify each option only once. Use --help for usage.', stderr);
    return 2;
  }
  if (values.help) return emit(help, stdout, stderr);
  if (values.version) return emit('0.2.0\n', stdout, stderr);
  if (!values.left || !values.right || !values['key-pairs']) {
    diagnose('Specify --left, --right, and --key-pairs. Use --help for usage.', stderr);
    return 2;
  }

  let report;
  let violations;
  try {
    const keyPairs = parseKeyPairs(values['key-pairs']);
    const maxInnerRows = parseMaxInnerRows(values['max-inner-rows']);
    report = await auditFiles(values.left, values.right, keyPairs);
    violations = evaluateJoinPolicy(report, {
      failOnManyToMany: values['fail-on-many-to-many'],
      maxInnerRows,
      failOnUnmatchedLeft: values['fail-on-unmatched-left'],
    });
  } catch (error) {
    diagnose(error instanceof CSVInputError ? error.message : 'Unable to audit CSV files.', stderr);
    return 2;
  }

  const outputStatus = emit(`${JSON.stringify(report, null, 2)}\n`, stdout, stderr);
  if (outputStatus !== 0) return outputStatus;
  for (const violation of violations) diagnose(violation, stderr);
  return violations.length > 0 ? 1 : 0;
}

function isCliEntry(path) {
  if (!path) return false;
  try {
    return import.meta.url === pathToFileURL(realpathSync(path)).href;
  } catch {
    return false;
  }
}

if (isCliEntry(process.argv[1])) {
  process.exitCode = await runCli(process.argv.slice(2));
}
