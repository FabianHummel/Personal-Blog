const isWindows =
  navigator.platform.startsWith('Win') ||
  /Windows/i.test(navigator.userAgent);

if (isWindows && !document.querySelector('[data-windows-scrollbars]')) {
  const stylesheet = document.createElement('link');
  stylesheet.rel = 'stylesheet';
  stylesheet.href = '/scrollbar.css';
  stylesheet.dataset.windowsScrollbars = '';
  document.head.append(stylesheet);
}
