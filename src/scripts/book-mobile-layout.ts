function showBookContentOnMobile() {
  const page = document.querySelector<HTMLElement>('#book-page');
  if (!page) return;

  if (window.innerWidth >= 1024) {
    page.classList.remove('book-page--enhanced');
    return;
  }

  page.classList.add('book-page--enhanced');
  requestAnimationFrame(() => {
    if (page.isConnected) page.scrollLeft = page.scrollWidth - page.clientWidth;
  });
}

document.addEventListener('astro:page-load', showBookContentOnMobile);
window.addEventListener('resize', showBookContentOnMobile);
showBookContentOnMobile();
