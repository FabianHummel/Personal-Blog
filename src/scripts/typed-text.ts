const observer = 'IntersectionObserver' in window
  ? new IntersectionObserver((entries, currentObserver) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;

        entry.target.classList.add('is-visible');
        currentObserver.unobserve(entry.target);
      }
    }, { threshold: 0.1 })
  : null;

function observeTypedText() {
  document.querySelectorAll<HTMLElement>('.typed-text--on-intersect:not(.typed-text--observed)').forEach((text) => {
    text.classList.add('typed-text--observed');

    if (observer) {
      observer.observe(text);
    } else {
      text.classList.add('is-visible');
    }
  });
}

document.addEventListener('astro:page-load', observeTypedText);
observeTypedText();
