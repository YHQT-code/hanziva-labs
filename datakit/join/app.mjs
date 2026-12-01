import { parseCSV } from '../compare/parse.mjs';
import { auditCSVJoin } from './audit.mjs';

const MAX_FILE_BYTES = 2 * 1024 * 1024;
const MAX_KEY_PAIRS = 3;
const MAX_DISPLAYED_GROUPS = 50;
const MAX_DISPLAYED_KEY_LENGTH = 160;
const numberFormat = new Intl.NumberFormat('en-US');

const SAMPLE_LEFT = `region,order_id,customer
US,001,North Books
US,001,North Books
US,002,Lakeside Bakery
EU,001,Hill Studio
EU,,Unknown
`;
const SAMPLE_RIGHT = `region,order_ref,payment
US,001,15.00
US,001,10.00
US,001,20.00
US,002,7.50
EU,009,9.00
EU,,3.00
`;

const byId = id => document.getElementById(id);
const form = byId('join-form');
const files = { left: byId('left-file'), right: byId('right-file') };
const fileLabels = { left: 'Left CSV', right: 'Right CSV' };
const fileNames = { left: byId('left-name'), right: byId('right-name') };
const emptyFileNames = Object.fromEntries(
  Object.entries(fileNames).map(([side, node]) => [side, node.textContent.trim()]),
);
const pairList = byId('pair-list');
const pairTemplate = byId('key-pair-template');
const addPairButton = byId('add-pair');
const auditButton = byId('audit-button');
const status = byId('join-status');
const results = byId('join-results');
const groupFilter = byId('group-filter');
const groupRows = byId('group-rows');
const groupSummary = byId('group-summary');
const downloadReport = byId('download-report');
const reportStatus = byId('report-status');
const counterNames = {
  projected: ['inner', 'left', 'right', 'full'],
  rows: ['left', 'right', 'leftBlank', 'rightBlank', 'leftUnmatched', 'rightUnmatched'],
  keys: ['matched', 'leftOnly', 'rightOnly', 'duplicateLeft', 'duplicateRight', 'manyToMany'],
};
const counters = Object.entries(counterNames).flatMap(([section, names]) => names.map(name => ({
  section,
  name,
  node: byId(`${section}-${name.replace(/[A-Z]/g, letter => `-${letter.toLowerCase()}`)}`),
})));

const newSource = () => ({ table: null, reading: false, error: '', name: '' });
const source = { left: newSource(), right: newSource() };
const sides = Object.keys(source);
const pairControls = [];
let report;

function setStatus(message, isError = false) {
  status.textContent = message;
  status.toggleAttribute('data-error', isError);
}

function clearResults() {
  report = null;
  results.hidden = true;
  groupRows.replaceChildren();
  groupSummary.textContent = '';
  downloadReport.disabled = true;
  reportStatus.textContent = '';
}

function updateForm() {
  const tablesReady = source.left.table && source.right.table;
  const headers = Object.fromEntries(sides.map(side => [side, source[side].table?.headers ?? []]));
  const pairLimit = Math.min(MAX_KEY_PAIRS, headers.left.length, headers.right.length);

  while (tablesReady && pairControls.length > pairLimit) {
    pairControls.pop().row.remove();
  }

  for (const side of sides) {
    fileNames[side].textContent = source[side].name || emptyFileNames[side];
    if (!source[side].table) continue;
    for (const { values } of pairControls) {
      if (!headers[side].includes(values[side])) values[side] = '';
    }
  }

  for (const [index, { row, selects, remove, values }] of pairControls.entries()) {
    const number = index + 1;
    const pairNumber = row.querySelector('[data-pair-number]');
    if (pairNumber) pairNumber.textContent = String(number);
    remove.hidden = pairControls.length === 1;
    remove.setAttribute('aria-label', `Remove key pair ${number}`);

    for (const side of sides) {
      const select = selects[side];
      const used = new Set(pairControls.map(pair => pair.values[side]));
      const options = headers[side].map(header => {
        const option = new Option(header, header);
        option.disabled = header !== values[side] && used.has(header);
        return option;
      });
      const placeholder = headers[side].length ? 'Choose a column' : `Choose the ${side} CSV first`;
      select.replaceChildren(new Option(placeholder, ''), ...options);
      select.disabled = !headers[side].length;
      select.value = headers[side].length ? values[side] : '';
      select.setAttribute('aria-label', `${fileLabels[side]} key column for pair ${number}`);
    }
  }

  const allKeysSelected = pairControls.every(({ values }) => values.left && values.right);
  addPairButton.disabled = !tablesReady || pairControls.length >= pairLimit;
  auditButton.disabled = !tablesReady || !allKeysSelected;

  const errors = sides.map(side => source[side].error).filter(Boolean);
  if (errors.length) setStatus(errors.join(' '), true);
  else if (sides.some(side => source[side].reading)) setStatus('Reading CSV files locally…');
  else if (!tablesReady) setStatus('Choose two CSV files or load the sample.');
  else if (!allKeysSelected) setStatus('Choose the corresponding columns for each key pair.');
  else setStatus('Ready to audit the selected keys.');
}

function appendPair(values = { left: '', right: '' }) {
  const row = pairTemplate.content.firstElementChild.cloneNode(true);
  const selects = Object.fromEntries(sides.map(side => [side, row.querySelector(`[data-${side}-key]`)]));
  const remove = row.querySelector('[data-remove-pair]');
  const pair = { row, selects, remove, values };

  for (const side of sides) {
    selects[side].addEventListener('change', () => {
      values[side] = selects[side].value;
      clearResults();
      updateForm();
    });
  }

  remove.addEventListener('click', () => {
    if (pairControls.length === 1) return;
    const index = pairControls.indexOf(pair);
    pairControls.splice(index, 1);
    row.remove();
    clearResults();
    updateForm();
    pairControls[Math.min(index, pairControls.length - 1)].selects.left.focus();
  });

  pairControls.push(pair);
  pairList.append(row);
  return pair;
}

async function readFile(side) {
  const file = files[side].files[0];
  const state = newSource();
  source[side] = state;
  clearResults();

  if (!file) {
    updateForm();
    return;
  }

  state.name = file.name;
  if (file.size > MAX_FILE_BYTES) {
    state.error = `${fileLabels[side]} exceeds the 2 MiB file limit.`;
    updateForm();
    return;
  }

  state.reading = true;
  updateForm();
  try {
    let bytes;
    try {
      bytes = await file.arrayBuffer();
    } catch {
      throw new Error('The selected file could not be read.');
    }
    if (source[side] !== state) return;

    let text;
    try {
      text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    } catch {
      throw new Error('Use a UTF-8 encoded file.');
    }
    state.table = parseCSV(text);
  } catch (error) {
    if (source[side] !== state) return;
    state.error = `${fileLabels[side]}. ${error.message || 'The selected file could not be read.'}`;
  } finally {
    if (source[side] === state) {
      state.reading = false;
      updateForm();
    }
  }
}

function resetInputs() {
  for (const side of sides) {
    files[side].value = '';
    source[side] = newSource();
  }
  pairControls.length = 0;
  pairList.replaceChildren();
  clearResults();
}

const groupFilters = {
  'many-to-many': group => group.leftRows > 1 && group.rightRows > 1,
  duplicates: group => group.leftRows > 1 || group.rightRows > 1,
  'left-only': group => group.rightRows === 0,
  'right-only': group => group.leftRows === 0,
  all: () => true,
};

function appendGroup(group, fragment) {
  const row = document.createElement('tr');
  const key = document.createElement('th');
  const value = document.createElement('code');
  const preview = group.values.map(text => (
    text.length > MAX_DISPLAYED_KEY_LENGTH ? `${text.slice(0, MAX_DISPLAYED_KEY_LENGTH)}…` : text
  ));

  key.scope = 'row';
  value.dir = 'auto';
  value.textContent = JSON.stringify(preview);
  key.append(value);
  row.append(key);

  for (const count of [group.leftRows, group.rightRows, group.matchedRows]) {
    const cell = document.createElement('td');
    cell.textContent = numberFormat.format(count);
    row.append(cell);
  }
  fragment.append(row);
}

function renderGroups() {
  const groups = report.groups.filter(groupFilters[groupFilter.value]);
  groups.sort((first, second) => (
    second.matchedRows - first.matchedRows || (second.leftRows + second.rightRows) - (first.leftRows + first.rightRows)
  ));
  const displayed = groups.slice(0, MAX_DISPLAYED_GROUPS);
  const fragment = document.createDocumentFragment();
  for (const group of displayed) appendGroup(group, fragment);
  groupRows.replaceChildren(fragment);

  const containsLongKeys = displayed.some(group => group.values.some(value => value.length > MAX_DISPLAYED_KEY_LENGTH));
  const count = `Showing ${numberFormat.format(displayed.length)} of ${numberFormat.format(groups.length)} keys.`;
  const previewNotice = ' Long values are shortened in this preview.';
  groupSummary.textContent = groups.length ? count + (containsLongKeys ? previewNotice : '') : 'No keys in this view.';
}

function runAudit() {
  if (auditButton.disabled) return;
  clearResults();
  try {
    report = auditCSVJoin(source.left.table, source.right.table, pairControls.map(({ values }) => values));
  } catch (error) {
    setStatus(error.message || 'The selected columns could not be audited.', true);
    return;
  }

  for (const { section, name, node } of counters) node.textContent = numberFormat.format(report[section][name]);
  groupFilter.value = 'many-to-many';
  renderGroups();
  results.hidden = false;
  downloadReport.disabled = false;
  setStatus('Join audit complete.');
}

for (const side of sides) files[side].addEventListener('change', () => void readFile(side));
addPairButton.addEventListener('click', () => {
  if (addPairButton.disabled) return;
  const pair = appendPair();
  clearResults();
  updateForm();
  pair.selects.left.focus();
});
byId('load-sample').addEventListener('click', () => {
  resetInputs();
  source.left = { ...newSource(), table: parseCSV(SAMPLE_LEFT), name: 'Sample orders' };
  source.right = { ...newSource(), table: parseCSV(SAMPLE_RIGHT), name: 'Sample payments' };
  appendPair({ left: 'region', right: 'region' });
  appendPair({ left: 'order_id', right: 'order_ref' });
  updateForm();
  runAudit();
});
form.addEventListener('reset', event => {
  event.preventDefault();
  resetInputs();
  appendPair();
  updateForm();
});
form.addEventListener('submit', event => {
  event.preventDefault();
  runAudit();
});
groupFilter.addEventListener('change', () => { if (report) renderGroups(); });
downloadReport.addEventListener('click', () => {
  if (!report) return;
  const { rows, keys, projected } = report;
  const contents = JSON.stringify({ format: 'hanziva-csv-join-audit/v1', rows, keys, projected }, null, 2) + '\n';
  const url = URL.createObjectURL(new Blob([contents], { type: 'application/json;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'csv-join-audit.json';
  try {
    document.body.append(link);
    link.click();
    reportStatus.textContent = 'Summary JSON prepared with counts only.';
  } finally {
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
});

appendPair();
updateForm();
