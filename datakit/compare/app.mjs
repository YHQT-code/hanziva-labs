import { parseCSV } from './parse.mjs';
import { compareCSV } from './compare.mjs';

const MAX_FILE_BYTES = 2 * 1024 * 1024;
const PAGE_SIZE = 25;
const STATUS_LABELS = {
  added: 'Added',
  removed: 'Removed',
  modified: 'Modified',
  unchanged: 'Unchanged',
};

const SAMPLE_BEFORE = `order_id,amount,event_date
00123,0.10,2026-11-01
00124,0.20,2026-11-02
00125,0.20,2026-11-03
`;
const SAMPLE_AFTER = `event_date,order_id,amount
2026-11-03,00125,0.25
2026-11-04,00126,0.40
2026-11-01,00123,0.10
`;

const byId = id => document.getElementById(id);
const form = byId('compare-form');
const files = { before: byId('before-file'), after: byId('after-file') };
const fileNames = { before: byId('before-name'), after: byId('after-name') };
const keyColumn = byId('key-column');
const compareButton = byId('compare-button');
const loadSample = byId('load-sample');
const status = byId('compare-status');
const results = byId('compare-results');
const statusFilter = byId('status-filter');
const resultRows = byId('result-rows');
const prevButton = byId('page-prev');
const nextButton = byId('page-next');
const pageSummary = byId('page-summary');
const downloadReport = byId('download-report');
const includeReportDetails = byId('include-report-details');
const reportStatus = byId('report-status');
const counters = Object.keys(STATUS_LABELS).map(key => [key, byId('count-' + key)]);

const newInput = () => ({ table: null, pending: false, error: '', name: '' });
const input = { before: newInput(), after: newInput() };
let report = null;
let displayedRows = [];
let page = 0;
let preferredKey = '';

function setStatus(message, isError = false) {
  status.textContent = message;
  status.classList.toggle('is-error', isError);
}

function clearResults() {
  report = null;
  displayedRows = [];
  page = 0;
  results.hidden = true;
  resultRows.replaceChildren();
  if (downloadReport && includeReportDetails) {
    downloadReport.disabled = true;
    includeReportDetails.checked = false;
    includeReportDetails.disabled = true;
  }
  if (reportStatus) reportStatus.textContent = '';
}

function updateForm() {
  if (keyColumn.value) preferredKey = keyColumn.value;
  for (const [side, output] of Object.entries(fileNames)) {
    if (output) output.textContent = input[side].name;
  }
  const { before, after } = input;
  const tablesReady = Boolean(before.table && after.table);
  const afterHeaders = new Set(after.table?.headers);
  const keys = tablesReady ? before.table.headers.filter(header => afterHeaders.has(header)) : [];
  const previous = keys.includes(preferredKey) ? preferredKey : '';
  keyColumn.replaceChildren(...keys.map(key => new Option(key, key)));
  if (keys.length !== 0) keyColumn.value = previous || (keys.includes('order_id') ? 'order_id' : keys[0]);
  keyColumn.disabled = compareButton.disabled = keys.length === 0;

  if (before.error || after.error) {
    setStatus([before.error, after.error].filter(Boolean).join(' '), true);
  } else if (before.pending || after.pending) {
    setStatus('Reading CSV files locally…');
  } else if (keys.length) {
    setStatus('Choose a key column, then compare the files.');
  } else if (tablesReady) {
    setStatus('The files have no column name in common.', true);
  } else {
    setStatus('Choose two CSV files or load the sample.');
  }
}

async function readFile(side) {
  const file = files[side].files[0];
  const state = newInput();
  input[side] = state;
  clearResults();
  if (!file) {
    updateForm();
    return;
  }

  const label = side === 'before' ? 'Before CSV' : 'After CSV';
  state.name = file.name;
  if (file.size > MAX_FILE_BYTES) {
    state.error = `${label} exceeds the 2 MiB file limit.`;
    updateForm();
    return;
  }

  state.pending = true;
  updateForm();

  try {
    let bytes;
    try {
      bytes = await file.arrayBuffer();
    } catch {
      throw new Error('The selected file could not be read.');
    }
    if (input[side] !== state) return;

    let text;
    try {
      text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    } catch {
      throw new Error('Use a UTF-8 encoded file.');
    }
    state.table = parseCSV(text);
  } catch (error) {
    if (input[side] !== state) return;
    state.error = `${label}. ${error.message || 'The selected file could not be read.'}`;
  } finally {
    if (input[side] === state) {
      state.pending = false;
      updateForm();
    }
  }
}

function resetInputs() {
  preferredKey = '';
  for (const [side, file] of Object.entries(files)) {
    file.value = '';
    input[side] = newInput();
  }
  clearResults();
  updateForm();
}

loadSample.addEventListener('click', () => {
  resetInputs();
  input.before.table = parseCSV(SAMPLE_BEFORE);
  input.after.table = parseCSV(SAMPLE_AFTER);
  input.before.name = 'Sample before CSV';
  input.after.name = 'Sample after CSV';
  updateForm();
  setStatus('Sample files loaded. Select Compare to match the orders by order_id.');
});

for (const [side, file] of Object.entries(files)) {
  file.addEventListener('change', () => void readFile(side));
}
form.addEventListener('reset', event => {
  event.preventDefault();
  resetInputs();
});
keyColumn.addEventListener('change', () => {
  preferredKey = keyColumn.value;
  clearResults();
  updateForm();
});

function changedCells(changes) {
  if (!changes.length) return document.createTextNode('—');
  const list = document.createElement('ul');
  list.className = 'changed-cells';
  for (const { column, before, after } of changes) {
    const item = document.createElement('li');
    const name = document.createElement('strong');
    const oldValue = document.createElement('span');
    const newValue = document.createElement('span');
    oldValue.dir = newValue.dir = 'auto';
    name.textContent = column + ': ';
    oldValue.textContent = before === '' ? '[empty]' : before;
    newValue.textContent = after === '' ? '[empty]' : after;
    item.append(name, oldValue, ' → ', newValue);
    list.append(item);
  }
  return list;
}

function appendResult(row, container) {
  const tr = document.createElement('tr');
  const key = document.createElement('th');
  const rowStatus = document.createElement('td');
  const changes = document.createElement('td');
  tr.dataset.status = row.status;
  key.scope = 'row';
  key.dir = 'auto';
  key.textContent = row.key;
  rowStatus.textContent = STATUS_LABELS[row.status];
  changes.append(changedCells(row.changes));
  tr.append(key, rowStatus, changes);
  container.append(tr);
}

function renderPage() {
  const offset = page * PAGE_SIZE;
  const end = Math.min(offset + PAGE_SIZE, displayedRows.length);
  const fragment = document.createDocumentFragment();
  for (const row of displayedRows.slice(offset, end)) appendResult(row, fragment);
  resultRows.replaceChildren(fragment);
  prevButton.disabled = page === 0;
  nextButton.disabled = end >= displayedRows.length;
  pageSummary.textContent = end ? `Rows ${offset + 1}–${end} of ${displayedRows.length}` : 'No rows in this view.';
}

function applyFilter() {
  const filter = statusFilter.value;
  displayedRows = filter === 'all' ? report.rows : report.rows.filter(row => row.status === filter);
  page = 0;
  renderPage();
}

statusFilter.addEventListener('change', () => { if (report) applyFilter(); });
prevButton.addEventListener('click', () => {
  if (!report || prevButton.disabled) return;
  page -= 1;
  renderPage();
});
nextButton.addEventListener('click', () => {
  if (!report || nextButton.disabled) return;
  page += 1;
  renderPage();
});

downloadReport?.addEventListener('click', () => {
  if (!report || !includeReportDetails) return;
  const withDetails = includeReportDetails.checked;
  const payload = { format: 'hanziva-csv-compare/v1', counts: report.counts };
  if (withDetails) {
    payload.key_column = report.keyColumn;
    payload.rows = report.rows;
  }

  const contents = JSON.stringify(payload, null, 2) + '\n';
  const url = URL.createObjectURL(new Blob([contents], { type: 'application/json;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'csv-compare-report.json';
  try {
    document.body.append(link);
    link.click();
    if (reportStatus) {
      reportStatus.textContent = withDetails ? 'JSON report prepared with row details.' : 'Summary JSON prepared with counts only.';
    }
  } finally {
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
});

form.addEventListener('submit', event => {
  event.preventDefault();
  if (compareButton.disabled) return;
  clearResults();
  try {
    const key = keyColumn.value;
    report = { ...compareCSV(input.before.table, input.after.table, key), keyColumn: key };
  } catch (error) {
    setStatus(error.message, true);
    return;
  }

  for (const [key, counter] of counters) counter.textContent = report.counts[key];
  statusFilter.value = 'all';
  applyFilter();
  results.hidden = false;
  if (downloadReport && includeReportDetails) {
    downloadReport.disabled = false;
    includeReportDetails.disabled = false;
  }
  setStatus('Comparison complete.');
});

updateForm();
