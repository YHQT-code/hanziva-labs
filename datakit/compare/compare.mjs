const defaultDiagnostics = {
  mismatchedColumns: 'The CSV files must have the same column names.',
  missingKey: 'Choose a key column present in both files.',
  blankKey: (side, row) => `${side} data row ${row} has a blank key.`,
  duplicateKey: (side, row) => `${side} data row ${row} repeats an earlier key.`,
};

function indexRows(table, keyIndex, side, diagnostics) {
  const indexed = new Map();
  for (const [index, row] of table.rows.entries()) {
    const value = row[keyIndex];
    if (value.trim() === '') {
      throw new Error(diagnostics.blankKey(side, index + 1));
    }
    if (indexed.has(value)) {
      throw new Error(diagnostics.duplicateKey(side, index + 1));
    }
    indexed.set(value, row);
  }
  return indexed;
}

export function compareCSV(before, after, key, diagnostics = defaultDiagnostics) {
  const afterColumns = new Map(after.headers.map((name, index) => [name, index]));
  if (before.headers.length !== after.headers.length ||
      before.headers.some(name => !afterColumns.has(name))) {
    throw new Error(diagnostics.mismatchedColumns);
  }

  const keyIndex = before.headers.indexOf(key);
  if (keyIndex < 0) {
    throw new Error(diagnostics.missingKey);
  }

  const beforeRows = indexRows(before, keyIndex, 'Before', diagnostics);
  const afterRows = indexRows(after, afterColumns.get(key), 'After', diagnostics);
  const columns = before.headers.map((name, index) => ({
    name,
    before: index,
    after: afterColumns.get(name),
  }));
  const counts = { added: 0, removed: 0, modified: 0, unchanged: 0 };
  const rows = [];

  for (const [value, current] of afterRows) {
    const previous = beforeRows.get(value);
    if (!previous) {
      counts.added += 1;
      rows.push({ key: value, status: 'added', changes: [] });
      continue;
    }

    const changes = [];
    for (const column of columns) {
      const oldValue = previous[column.before];
      const newValue = current[column.after];
      if (oldValue !== newValue) {
        changes.push({ column: column.name, before: oldValue, after: newValue });
      }
    }
    const status = changes.length ? 'modified' : 'unchanged';
    counts[status] += 1;
    rows.push({ key: value, status, changes });
  }

  for (const value of beforeRows.keys()) {
    if (!afterRows.has(value)) {
      counts.removed += 1;
      rows.push({ key: value, status: 'removed', changes: [] });
    }
  }

  return { counts, rows };
}
