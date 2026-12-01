import assert from 'node:assert/strict';
import { test } from 'node:test';

import { compareCSV } from './compare.mjs';
import { MAX_CSV_CHARS, MAX_CSV_COLUMNS, MAX_CSV_ROWS, parseCSV } from './parse.mjs';

test('compares reordered rows and columns with exact text keys and values', () => {
  const before = parseCSV([
    'order_id,amount,note',
    '00125,009.50,"Large, blue"',
    '00008,12,Remove',
    '00403,10,Keep',
  ].join('\n'));
  const after = parseCSV([
    'note,order_id,amount',
    'Keep,00403,10',
    'New,125,009.50',
    '"Large, blue",00125,9.50',
  ].join('\n'));

  assert.deepEqual(compareCSV(before, after, 'order_id'), {
    counts: { added: 1, removed: 1, modified: 1, unchanged: 1 },
    rows: [
      { key: '00403', status: 'unchanged', changes: [] },
      { key: '125', status: 'added', changes: [] },
      {
        key: '00125',
        status: 'modified',
        changes: [{ column: 'amount', before: '009.50', after: '9.50' }],
      },
      { key: '00008', status: 'removed', changes: [] },
    ],
  });
});

test('keeps quoted commas, escaped quotes, newlines and uncoerced cell text', () => {
  const source = '\ufefforder_id,note,flag\r\n' +
    '00125,"Large, ""blue""\r\nSecond line",false\r\n\r\n' +
    '125,  keep spaces  ,';

  assert.deepEqual(parseCSV(source), {
    headers: ['order_id', 'note', 'flag'],
    rows: [
      ['00125', 'Large, "blue"\r\nSecond line', 'false'],
      ['125', '  keep spaces  ', ''],
    ],
  });
  assert.deepEqual(parseCSV('order_id,note\r'), { headers: ['order_id', 'note'], rows: [] });
});

test('rejects blank and duplicate keys without exposing key values', () => {
  const valid = parseCSV('order_id,note\n00125,Keep');
  const blank = parseCSV('order_id,note\n"  ",Blank');
  const duplicate = parseCSV('order_id,note\nprivate-order-key,First\nprivate-order-key,Second');

  assert.throws(() => compareCSV(blank, valid, 'order_id'), error =>
    error instanceof Error && /before.*blank.*key/i.test(error.message));
  assert.throws(() => compareCSV(valid, duplicate, 'order_id'), error =>
    error instanceof Error &&
    /after.*(?:repeats|duplicate).*key/i.test(error.message) &&
    !error.message.includes('private-order-key'));
});

test('rejects mismatched schemas before comparing rows', () => {
  const before = parseCSV('order_id,amount\n00125,10');
  const after = parseCSV('order_id,total\n00125,10');
  assert.throws(() => compareCSV(before, after, 'order_id'), Error);
});

test('rejects malformed CSV rather than accepting ambiguous rows', () => {
  for (const source of [
    'order_id,note\n00125,"not closed',
    'order_id,note\n00125,un"quoted',
    'order_id,note\n00125',
    'order_id,order_id\n00125,duplicate header',
    'order_id,  \n00125,blank header',
  ]) {
    assert.throws(() => parseCSV(source), Error);
  }
});

test('enforces the documented character, row and column bounds', () => {
  assert.throws(() => parseCSV('x'.repeat(MAX_CSV_CHARS + 1)), /character.*limit/i);
  assert.throws(() => parseCSV('order_id\n' + 'x\n'.repeat(MAX_CSV_ROWS + 1)), /data-row limit/i);
  const wideHeader = Array.from({ length: MAX_CSV_COLUMNS + 1 }, (_, column) => 'col' + column).join(',');
  assert.throws(() => parseCSV(wideHeader), /(?:more than|too many).*columns/i);
});
