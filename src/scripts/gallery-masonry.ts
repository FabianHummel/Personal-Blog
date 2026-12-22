import { BalancedMasonryGrid } from '@masonry-grid/vanilla';

if ('ResizeObserver' in window) {
  document.querySelectorAll<HTMLElement>('.gallery-grid').forEach((grid) => {
    grid.classList.add('gallery-grid--balanced');
    new BalancedMasonryGrid(grid);
  });
}
