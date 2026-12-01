const stages = [
  {
    state: 'CSV line 4', heading: 'Source value', amount: 'not-a-number', date: 'not-a-date',
    title: 'The original values are text.',
    note: 'The leading zeroes in the order ID identify this record. The amount and date are the fields to inspect.',
    next: 'Inspect the parsed values',
  },
  {
    state: 'Quality score 96.19', heading: 'Parsed value', amount: 'null', date: 'null',
    title: 'The row stays and both invalid values become null.',
    note: 'The template locks the amount to a decimal and the event date to a date. It allows the known conversion failures. The required event-date rule flags this record before repair.',
    next: 'See the keyed repair',
  },
  {
    state: 'Quality score 98.37', heading: 'Repaired value', amount: '0.25', date: '2026-11-03',
    title: 'The repair updates two fields for order 00125.',
    note: 'The template matches the order ID and checks that both parsed values are still null. It keeps seven rows and passes the score threshold of 90.',
    next: 'Review the original values',
  },
];

const byId = (name) => document.getElementById(name);
const stageButtons = [...document.querySelectorAll('[data-stage]')];
const choices = document.querySelector('.choices');
const answer = byId('answer');
const advance = byId('advance');
let current = 0;

function showStage(index) {
  current = index;
  const stage = stages[index];
  byId('state').textContent = stage.state;
  byId('value-heading').textContent = stage.heading;
  byId('amount').textContent = stage.amount;
  byId('event-date').textContent = stage.date;
  byId('result-title').textContent = stage.title;
  byId('result-note').textContent = stage.note;
  advance.textContent = stage.next;
  choices.hidden = index !== 0;
  answer.hidden = true;
  for (const [position, button] of stageButtons.entries()) {
    button.setAttribute('aria-pressed', String(position === index));
  }
}

for (const [index, button] of stageButtons.entries()) {
  button.addEventListener('click', () => showStage(index));
}
for (const button of choices.querySelectorAll('[data-answer]')) {
  button.addEventListener('click', () => {
    answer.textContent = button.dataset.answer === 'null'
      ? 'Correct. Open the parsed values to see both null fields and the quality finding.'
      : 'The row stays. With these field types and conversion failures allowed, the two fields become null.';
    answer.hidden = false;
  });
}
advance.addEventListener('click', () => showStage((current + 1) % stages.length));
for (const element of document.querySelectorAll('[data-interactive]')) element.hidden = false;
