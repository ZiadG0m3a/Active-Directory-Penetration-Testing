// Runs before first paint so the saved theme does not flash.
try {
  if (localStorage.getItem('theme') === 'light') document.documentElement.dataset.theme = 'light';
} catch { /* storage blocked: keep dark */ }
