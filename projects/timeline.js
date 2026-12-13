const timeline = document.querySelector('.research-thread');
const steps = [...timeline.querySelectorAll(':scope > ol > li > details')];
const expand = timeline.querySelector('[data-expand-all]');
const allOpen = () => steps.every(step => step.open);
function label() {
  expand.textContent = allOpen() ? 'Collapse all' : 'Expand all';
}
if (steps.length && expand) {
  expand.hidden = false;
  expand.addEventListener('click', () => {
    const open = !allOpen();
    for (const step of steps) step.open = open;
    label();
  });
  for (const step of steps) step.addEventListener('toggle', label);
  label();
}
