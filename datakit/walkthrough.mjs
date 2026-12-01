const stages = [
  {
    state: 'CSV line 4', heading: 'Source value', amount: 'not-a-number', date: 'not-a-date',
    title: 'The original values are text.',
    note: 'The leading zeroes in the order ID identify this record. The amount and date are the fields to inspect.',
    next: 'Inspect the parsed values',
  },
  {
    state: 'Quality score 96.19', heading: 'Parsed value', amount: null, date: null,
    title: 'The row stays and both invalid values become null.',
    note: 'The template locks the amount to a decimal and the event date to a date. It allows the known conversion failures. The required event-date rule flags this record before repair.',
  },
  {
    state: 'Quality score 98.37', heading: 'Repaired value',
    title: 'The repair updates two fields for order 00125.',
    next: 'Start over',
  },
];

// The amount and date columns from the published fixture after typed import.
const importedOrders = new Map([
  ['00123', { amount: '0.10', date: '2026-11-01' }],
  ['00124', { amount: '0.20', date: '2026-11-02' }],
  ['00125', { amount: null, date: null }],
  ['00126', { amount: '99999999999999999999.99', date: '2026-11-04' }],
  ['00127', { amount: null, date: '2026-11-05' }],
  ['00128', { amount: '0.30', date: '2026-11-06' }],
  ['00129', { amount: '0.40', date: '2026-11-07' }],
]);

const byId = (name) => document.getElementById(name);
const stageButtons = [...document.querySelectorAll('[data-stage]')];
const choices = document.querySelector('.choices');
const answer = byId('answer');
const advance = byId('advance');
const repairForm = byId('repair');
const orderField = byId('repair-order');
const amountField = byId('repair-amount');
const dateField = byId('repair-date');
const guardField = byId('repair-guard');
const repairFeedback = byId('repair-feedback');
let current = 0;
let repairedOrders = null;

function showStage(index, moveFocus = false) {
  current = index;
  const stage = stages[index];
  const values = index === 2 ? repairedOrders.get('00125') : stage;
  byId('state').textContent = stage.state;
  byId('value-heading').textContent = stage.heading;
  byId('amount').textContent = values.amount ?? 'null';
  byId('event-date').textContent = values.date ?? 'null';
  byId('result-title').textContent = stage.title;
  if (index === 2) {
    const unchanged = [...importedOrders].filter(([id, values]) => repairedOrders.get(id) === values).length;
    byId('result-note').textContent = `All ${repairedOrders.size} rows stay in the dataset. The other ${unchanged} rows stay unchanged, and the fixture passes the quality threshold of 90.`;
  } else {
    byId('result-note').textContent = stage.note;
  }
  advance.hidden = index === 1 && repairedOrders === null;
  advance.textContent = stage.next ?? 'Review the repair';
  choices.hidden = index !== 0;
  repairForm.hidden = index !== 1 || repairedOrders !== null;
  answer.textContent = '';
  stageButtons[2].disabled = repairedOrders === null;
  for (const [position, button] of stageButtons.entries()) {
    button.setAttribute('aria-pressed', String(position === index));
  }
  if (moveFocus) stageButtons[index].focus();
}

for (const [index, button] of stageButtons.entries()) {
  button.addEventListener('click', () => showStage(index));
}
for (const button of choices.querySelectorAll('[data-answer]')) {
  button.addEventListener('click', () => {
    const feedback = {
      text: 'Try again. The amount and date are converted to their declared types during import.',
      null: 'Correct. Open the parsed values to see both null fields and the quality finding.',
      drop: 'Try again. This template allows failed conversions and keeps the order in the dataset.',
    };
    answer.textContent = feedback[button.dataset.answer];
  });
}

function clearError() {
  const field = repairForm.querySelector('[aria-invalid="true"]');
  field?.removeAttribute('aria-invalid');
  field?.removeAttribute('aria-errormessage');
  repairFeedback.textContent = '';
}

function showError(field, message) {
  field.setAttribute('aria-invalid', 'true');
  field.setAttribute('aria-errormessage', repairFeedback.id);
  repairFeedback.textContent = message;
  field.focus();
}

repairForm.addEventListener('input', (event) => {
  if (event.target.matches('[aria-invalid="true"]')) clearError();
});

repairForm.addEventListener('submit', (event) => {
  event.preventDefault();
  clearError();
  const orderId = orderField.value;
  const order = importedOrders.get(orderId);
  if (!order) {
    showError(orderField, 'No order matches that ID. Include the leading zeroes.');
    return;
  }
  if (order.amount !== null || order.date !== null) {
    showError(orderField, 'This order has at least one populated value. Use the order with a null amount and date.');
    return;
  }
  if (amountField.value !== '0.25') {
    showError(amountField, 'Enter the amount from the published template, 0.25.');
    return;
  }
  if (dateField.value !== '2026-11-03') {
    showError(dateField, 'Enter the date from the published template, 2026-11-03.');
    return;
  }
  if (!guardField.checked) {
    showError(guardField, 'Require both imported values to be null before applying the repair.');
    return;
  }
  repairedOrders = new Map(importedOrders);
  repairedOrders.set(orderId, { amount: amountField.value, date: dateField.value });
  showStage(2, true);
});

advance.addEventListener('click', () => {
  if (current === 2) {
    clearError();
    repairForm.reset();
    repairedOrders = null;
    showStage(0, true);
  } else {
    showStage(current + 1, true);
  }
});

for (const element of document.querySelectorAll('[data-interactive]')) element.hidden = false;
showStage(0);
