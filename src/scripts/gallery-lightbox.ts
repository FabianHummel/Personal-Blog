document.addEventListener('keydown', (event) => {
  if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;

  const match = window.location.hash.match(/^#gallery-preview-(\d+)$/);
  if (!match) return;

  const lightbox = document.getElementById(`gallery-preview-${match[1]}`);
  if (!lightbox) return;

  if (event.key === 'Escape') {
    event.preventDefault();
    lightbox.querySelector<HTMLAnchorElement>('.gallery-close')?.click();
    return;
  }

  const selector = event.key === 'ArrowLeft'
    ? '.gallery-nav[aria-label="Previous image"]'
    : event.key === 'ArrowRight'
      ? '.gallery-nav[aria-label="Next image"]'
      : undefined;
  if (!selector) return;

  const link = lightbox.querySelector<HTMLAnchorElement>(selector);
  if (!link) return;
  event.preventDefault();
  link.click();
});
