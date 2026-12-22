import { BalancedMasonryGrid } from '@masonry-grid/vanilla';

const instances = new Map<HTMLElement, BalancedMasonryGrid>();

function initializeGalleryMasonry() {
  if (!('ResizeObserver' in window)) return;

  document.querySelectorAll<HTMLElement>('.gallery-grid').forEach((grid) => {
    if (instances.has(grid)) return;
    grid.classList.add('gallery-grid--balanced');
    instances.set(grid, new BalancedMasonryGrid(grid));
  });
}

document.addEventListener('astro:page-load', initializeGalleryMasonry);
document.addEventListener('astro:before-swap', () => {
  instances.forEach((instance) => instance.destroy());
  instances.clear();
});
initializeGalleryMasonry();
