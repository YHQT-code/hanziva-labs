import { constants } from 'node:fs';
import { open } from 'node:fs/promises';
import { compareCSV } from './compare.mjs';
import { parseCSV } from './parse.mjs';

export const MAX_FILE_BYTES = 2 * 1024 * 1024;

export class CSVInputError extends Error {
  name = 'CSVInputError';
}

async function readBytes(path, side) {
  if (typeof path !== 'string' || path.length === 0) {
    throw new CSVInputError(`${side} CSV requires a file path.`);
  }

  const sizeError = `${side} CSV must be at most 2 MiB.`;
  try {
    // Nonblocking open allows a named pipe to be rejected by stat without waiting for a writer.
    const file = await open(path, constants.O_RDONLY | constants.O_NONBLOCK);
    try {
      const info = await file.stat();
      if (!info.isFile()) throw new CSVInputError(`${side} CSV must be a regular file.`);
      if (info.size > MAX_FILE_BYTES) throw new CSVInputError(sizeError);

      // The end offset is inclusive, so growth past the limit can be detected with one extra byte.
      const chunks = [];
      let length = 0;
      for await (const chunk of file.createReadStream({ start: 0, end: MAX_FILE_BYTES, autoClose: false })) {
        length += chunk.length;
        if (length > MAX_FILE_BYTES) throw new CSVInputError(sizeError);
        chunks.push(chunk);
      }
      return Buffer.concat(chunks, length);
    } finally {
      await file.close();
    }
  } catch (error) {
    if (error instanceof CSVInputError) throw error;
    throw new CSVInputError(`${side} CSV could not be read.`);
  }
}

async function readCSV(path, side) {
  const bytes = await readBytes(path, side);
  let text;
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    throw new CSVInputError(`${side} CSV must use valid UTF-8.`);
  }

  try {
    return parseCSV(text);
  } catch (error) {
    // The parser describes validation failures by rule and line number.
    throw new CSVInputError(`${side} CSV: ${error.message}`);
  }
}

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
