#!/usr/bin/env node
import { realpathSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import metadata from '../../package.json' with { type: 'json' };
import { compareFiles, CSVInputError, makeReport } from './node.mjs';

const help = `Compare two UTF-8 CSV files by a shared key column.

Usage
  csv-key-diff --key COLUMN [--include-rows] BEFORE.csv AFTER.csv
  csv-key-diff --help
  csv-key-diff --version

JSON output contains only the four change counts by default. Add
--include-rows to include exact keys and changed cell values.

Each file may be up to 2 MiB. Exit codes are 0 for a match, 1 for changes,
and 2 for invalid input, usage, or an output error.
`;

function fail(message, stderr) {
  // Writing to a closed diagnostic stream must not change the exit status.
  try {
    const safe = message.replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu, character =>
      `\\u{${character.codePointAt(0).toString(16)}}`);
    stderr(`csv-key-diff: ${safe}\nUse --help for usage.\n`);
  } catch {
    // The caller may have closed stderr as well.
  }
  return 2;
}

function emit(text, status, stdout, stderr) {
  try {
    stdout(text);
    return status;
  } catch {
    return fail('Unable to write output.', stderr);
  }
}

export async function runCli(args, {
  // Synchronous writes surface output errors before a status is returned.
  stdout = text => writeFileSync(1, text),
  stderr = text => writeFileSync(2, text),
} = {}) {
  let command;
  try {
    command = parseArgs({
      args,
      options: {
        key: { type: 'string' },
        'include-rows': { type: 'boolean' },
        help: { type: 'boolean', short: 'h' },
        version: { type: 'boolean' },
      },
      allowPositionals: true,
    });
  } catch {
    return fail('Invalid command-line options.', stderr);
  }

  const { values, positionals } = command;
  if (values.help) return emit(help, 0, stdout, stderr);
  if (values.version) return emit(`${metadata.version}\n`, 0, stdout, stderr);
  if (!values.key) return fail('Specify a key column with --key.', stderr);
  if (positionals.length !== 2) return fail('Provide a before CSV and an after CSV.', stderr);

  let comparison;
  try {
    comparison = await compareFiles(positionals[0], positionals[1], values.key);
  } catch (error) {
    return fail(error instanceof CSVInputError ? error.message : 'Unable to compare CSV files.', stderr);
  }

  const report = makeReport(comparison, values.key, values['include-rows']);
  const { added, removed, modified } = report.counts;
  return emit(`${JSON.stringify(report, null, 2)}\n`, added + removed + modified > 0 ? 1 : 0, stdout, stderr);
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
