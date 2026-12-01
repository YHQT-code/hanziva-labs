import { compareCSV } from './compare.mjs';
import { CSVInputError, readCSV } from '../csv-node.mjs';

export { CSVInputError, MAX_FILE_BYTES } from '../csv-node.mjs';

export async function compareFiles(beforePath, afterPath, key) {
  const before = await readCSV(beforePath, 'Before');
  const after = await readCSV(afterPath, 'After');
  try {
    return compareCSV(before, after, key);
  } catch (error) {
    throw new CSVInputError(error.message);
  }
}

export function makeReport(result, key, includeRows = false) {
  const report = { format: 'hanziva-csv-compare/v1', counts: result.counts };
  if (includeRows === true) {
    report.key_column = key;
    report.rows = result.rows;
  }
  return report;
}
