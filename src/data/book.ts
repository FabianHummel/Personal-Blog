import type { AstroComponentFactory } from 'astro/runtime/server/index.js';
import rawBook from './book.json';

export const bookMarkdownComponents = import.meta.glob<AstroComponentFactory>('/src/content/book/**/*.md', {
  eager: true,
  import: 'default',
});

type RawBookEntry = {
  title?: string;
  children?: Record<string, RawBookEntry>;
  isDownloadable?: boolean;
};

export interface BookBreadcrumb {
  title: string;
  href?: string;
}

export interface BookEntry {
  title: string;
  slug: string;
  filePath: string;
  href?: string;
  kind: 'article' | 'pdf' | 'group';
  hasMarkdownContent: boolean;
  isDownloadable: boolean;
  section: string;
  breadcrumbs: BookBreadcrumb[];
  children: BookEntry[];
}

export function findFirstMarkdownEntry(entries: BookEntry[]): BookEntry | undefined {
  for (const entry of entries) {
    if (entry.hasMarkdownContent) return entry;
    const descendant = findFirstMarkdownEntry(entry.children);
    if (descendant) return descendant;
  }
}

function stripBookFileExtension(path: string) {
  return path
    .split('/')
    .map((segment) => /\.(?:md|pdf)$/.test(segment) ? segment.replace(/\.(?:md|pdf)$/, '') : segment)
    .join('/');
}

function buildEntries(
  entries: Record<string, RawBookEntry>,
  parentPath = '',
  parentBreadcrumbs: BookBreadcrumb[] = [],
): BookEntry[] {
  return Object.entries(entries).map(([key, entry]) => {
    const filePath = parentPath ? `${parentPath}/${key}` : key;
    const kind = key.endsWith('.md') ? 'article' : key.endsWith('.pdf') ? 'pdf' : 'group';
    const slug = stripBookFileExtension(filePath);
    const title = entry.title ?? key;
    const hasChildren = Boolean(entry.children && Object.keys(entry.children).length > 0);
    const childPath = kind === 'article' ? filePath.slice(0, -3) : kind === 'pdf' ? filePath.slice(0, -4) : filePath;
    const breadcrumbHref = kind === 'article'
      ? slug === 'welcome' ? '/book/' : `/book/${slug}`
      : kind === 'pdf'
        ? `/book/${slug}`
        : undefined;
    const breadcrumb = { title, href: breadcrumbHref };
    const children = entry.children
      ? buildEntries(entry.children, childPath, [...parentBreadcrumbs, breadcrumb])
      : [];
    const markdownPath = kind === 'article' ? filePath : kind === 'group' ? `${slug}.md` : undefined;
    const hasMarkdownContent = markdownPath
      ? Object.hasOwn(bookMarkdownComponents, `/src/content/book/${markdownPath}`)
      : false;
    const href = kind === 'article'
      ? slug === 'welcome' ? '/book/' : `/book/${slug}`
      : kind === 'pdf'
        ? `/book/${slug}`
        : hasMarkdownContent
          ? `/book/${slug}`
          : hasChildren ? findFirstMarkdownEntry(children)?.href ?? `/book/${slug}` : undefined;

    return {
      title,
      slug,
      filePath,
      href,
      kind,
      hasMarkdownContent,
      isDownloadable: Boolean(entry.isDownloadable),
      section: slug.split('/')[0],
      breadcrumbs: [...parentBreadcrumbs, breadcrumb],
      children,
    };
  });
}

export const bookTree = buildEntries(rawBook);

function flattenEntries(entries: BookEntry[]): BookEntry[] {
  return entries.flatMap((entry) => [entry, ...flattenEntries(entry.children)]);
}

export const bookEntries = flattenEntries(bookTree);
export const bookArticles = bookEntries.filter((entry) => entry.kind === 'article');

export function getBookNeighbors(slug: string) {
  const index = bookEntries.findIndex((entry) => entry.slug === slug);
  const current = bookEntries[index];
  if (!current) return { previous: undefined, next: undefined };

  const isContentEntry = (entry: BookEntry) =>
    entry.href !== undefined && (entry.hasMarkdownContent || entry.kind === 'pdf');
  const isNextEntry = (entry: BookEntry) =>
    isContentEntry(entry) || (entry.kind === 'group' && entry.children.length > 0);
  const folderHref = (entry: BookEntry) =>
    entry.kind === 'group' && entry.children.length > 0 ? `/book/${entry.slug}` : entry.href;
  const previousEntry = bookEntries
    .slice(0, index)
    .reverse()
    .find(isContentEntry);
  const nextEntry = bookEntries
    .slice(index + 1)
    .find(isNextEntry);
  const previous = previousEntry;
  const next = nextEntry ? { ...nextEntry, href: folderHref(nextEntry) } : undefined;

  return {
    previous: previous?.section === current.section ? previous : undefined,
    next: current.slug === 'welcome' || next?.section === current.section ? next : undefined,
  };
}
