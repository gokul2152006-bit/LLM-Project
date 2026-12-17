const input = document.getElementById('report-link');
const button = document.getElementById('copy-report');
const status = document.getElementById('copy-status');

if (input && button && status) {
  button.hidden = false;
  button.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(input.value);
      status.textContent = 'Report link copied.';
    } catch {
      input.focus();
      input.select();
      status.textContent = 'The report link is selected. Copy it from the field above.';
    }
  });
}
