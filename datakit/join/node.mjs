import { CSVInputError, MAX_FILE_BYTES, readCSV } from '../csv-node.mjs';
import { auditCSVJoin } from './audit.mjs';

export { CSVInputError } from '../csv-node.mjs';

export function parseKeyPairs(text) {
  if (typeof text !== 'string' || text.length > MAX_FILE_BYTES) {
    throw new CSVInputError('Key pairs must be a JSON array of one to three column pairs.');
  }

  let pairs;
  try {
    pairs = JSON.parse(text);
  } catch {
    throw new CSVInputError('Key pairs must be a JSON array of one to three column pairs.');
  }
  if (!Array.isArray(pairs) || pairs.length < 1 || pairs.length > 3) {
    throw new CSVInputError('Key pairs must be a JSON array of one to three column pairs.');
  }

  const isColumn = value => typeof value === 'string' && value.trim() && value.isWellFormed();
  if (pairs.some(pair => !pair || typeof pair !== 'object' || Array.isArray(pair) ||
      Object.keys(pair).length !== 2 || !isColumn(pair.left) || !isColumn(pair.right))) {
    throw new CSVInputError('Each key pair needs two nonblank column names, left and right.');
  }
  for (const side of ['left', 'right']) {
    if (new Set(pairs.map(pair => pair[side])).size !== pairs.length) {
      throw new CSVInputError('Use each key column only once per CSV file.');
    }
  }
  return pairs;
}

export function parseMaxInnerRows(value) {
  if (value === undefined) return undefined;

  if (typeof value !== 'string' || !/^\d+$/u.test(value) || !Number.isSafeInteger(Number(value))) {
    throw new CSVInputError('Maximum inner rows must be a nonnegative safe integer.');
  }
  return Number(value);
}

export async function auditFiles(leftPath, rightPath, keyPairs) {
  const left = await readCSV(leftPath, 'Left');
  const right = await readCSV(rightPath, 'Right');
  let audit;
  try {
    audit = auditCSVJoin(left, right, keyPairs);
  } catch {
    throw new CSVInputError('Choose an existing column from each CSV file for every key pair.');
  }
  return {
    format: 'hanziva-csv-join-audit/v1', rows: audit.rows, keys: audit.keys, projected: audit.projected,
  };
}

export function evaluateJoinPolicy(
  report, { failOnManyToMany = false, maxInnerRows, failOnUnmatchedLeft = false } = {},
) {
  const violations = [];
  if (failOnManyToMany && report.keys.manyToMany > 0) {
    violations.push('The join has many-to-many keys.');
  }
  if (maxInnerRows !== undefined && report.projected.inner > maxInnerRows) {
    violations.push('Projected inner rows exceed the configured maximum.');
  }
  if (failOnUnmatchedLeft && report.rows.leftUnmatched > 0) {
    violations.push('The left CSV has unmatched rows.');
  }
  return violations;
}
