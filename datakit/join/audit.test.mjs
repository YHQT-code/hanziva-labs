import assert from 'node:assert/strict';
import test from 'node:test';
import { parseCSV } from '../compare/parse.mjs';
import { auditCSVJoin } from './audit.mjs';

const orderPairs = [{ left: 'region', right: 'market' }, { left: 'id', right: 'ref' }];
const idPair = [{ left: 'id', right: 'ref' }];

function audit(leftCSV, rightCSV, pairs = idPair) {
  return auditCSVJoin(parseCSV(leftCSV), parseCSV(rightCSV), pairs);
}

test('projects multiplicative matches and unmatched rows for all four join types', () => {
  const result = audit(
    'region,id\nUS,001\nUS,001\nUS,002\nEU,001\nUS,',
    'market,ref\nUS,001\nUS,001\nUS,001\nUS,002\nEU,009\nUS,',
    orderPairs,
  );

  assert.deepEqual(result, {
    rows: { left: 5, right: 6, leftBlank: 1, rightBlank: 1, leftUnmatched: 2, rightUnmatched: 2 },
    keys: { matched: 2, leftOnly: 1, rightOnly: 1, duplicateLeft: 1, duplicateRight: 1, manyToMany: 1 },
    projected: { inner: 7, left: 9, right: 9, full: 11 },
    groups: [
      { values: ['US', '001'], leftRows: 2, rightRows: 3, matchedRows: 6 },
      { values: ['US', '002'], leftRows: 1, rightRows: 1, matchedRows: 1 },
      { values: ['EU', '001'], leftRows: 1, rightRows: 0, matchedRows: 0 },
      { values: ['EU', '009'], leftRows: 0, rightRows: 1, matchedRows: 0 },
    ],
  });
});

test('keeps three-part keys distinct and matches exact CSV text across differently named columns', () => {
  const result = audit(
    'region,id,kind\na|b,c,x\na,b|c,x\nkeep,001,x\nKeep,001,x\nkeep,1,x\nkeep, 001,x\nkeep,001,y\nnorth\u0000west,tip,x\nnorth,west\u0000tip,x\n"north,west","two\nlines",x',
    'market,ref,type\na,b|c,x\nkeep,001,x\nnorth,west\u0000tip,x\n"north,west","two\nlines",x',
    [...orderPairs, { left: 'kind', right: 'type' }],
  );

  assert.deepEqual(result.projected, { inner: 4, left: 10, right: 4, full: 10 });
  assert.deepEqual(result.groups.filter(group => group.matchedRows > 0).map(group => group.values), [
    ['a', 'b|c', 'x'], ['keep', '001', 'x'], ['north', 'west\u0000tip', 'x'], ['north,west', 'two\nlines', 'x'],
  ]);
  assert.equal(result.keys.leftOnly, 6);
  assert.equal(result.keys.duplicateLeft, 0);
});

test('treats any whitespace-only key component as unmatched while retaining padded keys', () => {
  const result = audit(
    'region,id\nUS," \t"\nUS,\nUS,001\nUS,001\nUS, 002',
    'market,ref\nUS," \t"\nUS,\nUS,001\nUS,002 ',
    orderPairs,
  );

  assert.deepEqual(result.rows, { left: 5, right: 4, leftBlank: 2, rightBlank: 2, leftUnmatched: 3, rightUnmatched: 3 });
  assert.deepEqual(result.projected, { inner: 2, left: 5, right: 5, full: 8 });
  assert.equal(result.keys.duplicateLeft, 1);
  assert.equal(result.keys.manyToMany, 0);
  assert.deepEqual(result.groups.map(group => group.values), [['US', '001'], ['US', ' 002'], ['US', '002 ']]);
});

test('accepts a header-only table and counts duplicate keys without a counterpart', () => {
  const result = audit('id\n', 'region,ref\nUS,003\nUS,003\nEU,');

  assert.deepEqual(result.rows, { left: 0, right: 3, leftBlank: 0, rightBlank: 1, leftUnmatched: 0, rightUnmatched: 3 });
  assert.deepEqual(result.keys, { matched: 0, leftOnly: 0, rightOnly: 1, duplicateLeft: 0, duplicateRight: 1, manyToMany: 0 });
  assert.deepEqual(result.projected, { inner: 0, left: 0, right: 3, full: 3 });
  assert.deepEqual(result.groups, [{ values: ['003'], leftRows: 0, rightRows: 2, matchedRows: 0 }]);
});

test('rejects missing, repeated, or excessive key columns without disclosing input', () => {
  const left = parseCSV('id,a,b,c\n001,2,3,4');
  const right = parseCSV('ref,d,e,f\n001,2,3,4');
  for (const pairs of [
    null,
    [],
    [null],
    [{ left: 'private-missing-header', right: 'ref' }],
    [...idPair, { left: 'id', right: 'd' }],
    [...idPair, { left: 'a', right: 'ref' }],
    [...idPair, { left: 'a', right: 'd' }, { left: 'b', right: 'e' }, { left: 'c', right: 'f' }],
  ]) {
    assert.throws(() => auditCSVJoin(left, right, pairs), error => {
      assert.match(error.message, /\S/);
      assert.doesNotMatch(error.message, /private-missing-header|001/);
      return true;
    });
  }
});

test('counts a 400-million-row join as a single group at the CSV row limit', () => {
  const repeatedRows = 'hot\n'.repeat(20_000);
  const result = audit(`id\n${repeatedRows}`, `ref\n${repeatedRows}`);

  assert.deepEqual(result.projected, { inner: 400_000_000, left: 400_000_000, right: 400_000_000, full: 400_000_000 });
  assert.deepEqual(result.groups, [{ values: ['hot'], leftRows: 20_000, rightRows: 20_000, matchedRows: 400_000_000 }]);
});
