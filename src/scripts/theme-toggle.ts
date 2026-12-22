const themeStorageKey = 'site-theme';
const systemTheme = window.matchMedia('(prefers-color-scheme: dark)');

function getSystemTheme(): 'light' | 'dark' {
  return systemTheme.matches ? 'dark' : 'light';
}

function restoreThemeToggle() {
  const toggle = document.querySelector<HTMLInputElement>('#theme-toggle');
  if (!toggle) return;

  const savedTheme = localStorage.getItem(themeStorageKey);
  toggle.checked =
    savedTheme === 'dark'
      ? getSystemTheme() === 'light'
      : savedTheme === 'light'
        ? getSystemTheme() === 'dark'
        : false;
}

document.addEventListener('change', (event) => {
  const target = event.target;
  if (!(target instanceof HTMLInputElement) || target.id !== 'theme-toggle') return;

  const system = getSystemTheme();
  const selectedTheme = target.checked
    ? system === 'dark' ? 'light' : 'dark'
    : system;
  localStorage.setItem(themeStorageKey, selectedTheme);
});

systemTheme.addEventListener('change', restoreThemeToggle);
document.addEventListener('astro:page-load', restoreThemeToggle);
restoreThemeToggle();
