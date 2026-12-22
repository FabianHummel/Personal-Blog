import path from 'node:path';
import { fileURLToPath } from 'node:url';
import book from '../data/book.json' with { type: 'json' };

const bookContentDirectory = path.resolve('src/content/book');
const articleTitles = new Map();

function addArticleTitles(entries, parentPath = '') {
  for (const [key, entry] of Object.entries(entries)) {
    const filePath = parentPath ? `${parentPath}/${key}` : key;
    if (key.endsWith('.md')) {
      const slug = filePath.split('/').map((part) => part.replace(/\.md$/, '')).join('/');
      articleTitles.set(slug, entry.title ?? key);
    }

    const childPath = key.endsWith('.md') ? filePath.slice(0, -3) : filePath;
    if (entry.children) addArticleTitles(entry.children, childPath);
  }
}

addArticleTitles(book);

function escapeAttribute(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('"', '&quot;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
}

function kebabCase(property) {
  return property.startsWith('--') ? property : property.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);
}

function styleText(style) {
  return Object.entries(style)
    .map(([property, value]) => `${kebabCase(property)}:${value}`)
    .join(';');
}

function parseMediaUrl(url) {
  if (/^(?:https?:|data:|blob:|\/\/)/i.test(url)) {
    return { path: url, params: new URLSearchParams(), external: true };
  }

  const queryIndex = url.lastIndexOf('?');
  if (queryIndex !== -1) {
    return {
      path: url.slice(0, queryIndex),
      params: new URLSearchParams(url.slice(queryIndex + 1)),
      external: false,
    };
  }

  const fragmentDirectives = url.match(/#(desktop|mobile)&(.+)$/);
  if (fragmentDirectives) {
    const [fragment, mode, query] = fragmentDirectives;
    return {
      path: `${url.slice(0, -fragment.length)}#${mode}`,
      params: new URLSearchParams(query),
      external: false,
    };
  }

  return {
    path: url,
    params: new URLSearchParams(),
    external: false,
  };
}

function resolveBookAsset(url, articleDirectory) {
  if (/^(?:https?:|data:|blob:|\/\/|\/)/i.test(url)) return url;

  const hashIndex = url.indexOf('#');
  const pathname = hashIndex === -1 ? url : url.slice(0, hashIndex);
  const fragment = hashIndex === -1 ? '' : url.slice(hashIndex);
  const resolved = path.posix.normalize(path.posix.join(articleDirectory, pathname));
  if (resolved === '..' || resolved.startsWith('../')) {
    throw new Error(`Book media path escapes the Book directory: ${url}`);
  }
  return `/book/${resolved}${fragment}`;
}

function mediaPresentation(params, existingClass = '') {
  const classes = existingClass.split(/\s+/).filter(Boolean);
  const align = params.get('align');
  if (align) {
    classes.push('align');
    if (['left', 'right', 'center'].includes(align)) classes.push(align);
  }
  classes.push(...(params.get('class') ?? '').split(',').filter(Boolean));
  const theme = params.get('theme');
  if (theme === 'light') classes.push('light-only');
  if (theme === 'dark') classes.push('dark-only');

  const style = {};
  const extraStyle = params.get('style');
  if (extraStyle) {
    let parsed;
    try {
      parsed = JSON.parse(extraStyle);
    } catch (error) {
      throw new Error(`Invalid style query parameter in Book Markdown: ${error.message}`);
    }
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new Error('Book Markdown style query parameters must be JSON objects.');
    }
    Object.assign(style, parsed);
  }

  for (const dimension of ['width', 'height']) {
    const value = params.get(dimension);
    if (value) style[dimension] = value;
  }
  if (params.has('border')) style.borderStyle = 'solid';
  if (theme) style['--theme-image-display'] = 'block';

  return {
    className: [...new Set(classes)].join(' '),
    style: styleText(style),
  };
}

function makeImageHtml(node, articleDirectory) {
  const parsed = parseMediaUrl(node.url);
  const hashIndex = parsed.path.indexOf('#');
  const assetPath = hashIndex === -1 ? parsed.path : parsed.path.slice(0, hashIndex);
  const fragment = hashIndex === -1 ? '' : parsed.path.slice(hashIndex + 1);
  const fragmentClass = ['desktop', 'mobile'].includes(fragment) ? fragment : '';
  const presentation = mediaPresentation(parsed.params, fragmentClass);
  const src = parsed.external
    ? node.url
    : resolveBookAsset(fragmentClass ? assetPath : parsed.path, articleDirectory);
  const extension = path.posix.extname(assetPath).toLowerCase();
  const attributes = [
    `src="${escapeAttribute(src)}"`,
    `alt="${escapeAttribute(node.alt ?? '')}"`,
  ];
  if (node.title) attributes.push(`title="${escapeAttribute(node.title)}"`);
  if (presentation.className) attributes.push(`class="${escapeAttribute(presentation.className)}"`);
  if (presentation.style) attributes.push(`style="${escapeAttribute(presentation.style)}"`);

  if (['.webm', '.mov', '.mp4'].includes(extension)) {
    const autoplay = parsed.params.has('gif') || parsed.params.has('autoplay');
    const controls = !parsed.params.has('gif');
    return `<video ${attributes.join(' ')}${controls ? ' controls' : ''}${autoplay ? ' autoplay muted loop playsinline' : ''}><track kind="captions" /></video>`;
  }

  return `<img ${attributes.join(' ')} />`;
}

function parseHtmlAttributes(html) {
  const attributes = {};
  const regex = /([\w-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s/>]+)))?/g;
  let match;
  while ((match = regex.exec(html)) !== null) {
    const [, name, doubleQuoted, singleQuoted, unquoted] = match;
    if (name.toLowerCase() === 'iframe') continue;
    attributes[name.toLowerCase()] = doubleQuoted ?? singleQuoted ?? unquoted ?? '';
  }
  return attributes;
}

function makeIframeHtml(value) {
  const match = value.match(/<iframe\b([^>]*)\/?>/i);
  if (!match) return value;
  const attributes = parseHtmlAttributes(match[1]);
  if (!attributes.src) return value;

  const src = attributes.src;
  const queryIndex = src.lastIndexOf('?');
  const params = new URLSearchParams(queryIndex === -1 ? '' : src.slice(queryIndex + 1));
  const presentation = mediaPresentation(params, attributes.class ?? '');
  const width = attributes.width || '560';
  const height = attributes.height || '315';
  const containerStyle = {
    aspectRatio: `${Number.parseFloat(width) || 560}/${Number.parseFloat(height) || 315}`,
  };
  const classes = ['iframe-container', 'relative', presentation.className].filter(Boolean).join(' ');
  const iframeAttributes = Object.entries(attributes)
    .filter(([name]) => name !== 'class' && name !== 'style')
    .map(([name, attributeValue]) => `${name}="${escapeAttribute(attributeValue)}"`);
  const iframeStyle = {
    width: '100%',
    height: '100%',
    position: 'absolute',
    inset: '0',
  };
  const outerStyle = [styleText(containerStyle), presentation.style].filter(Boolean).join(';');
  iframeAttributes.push(`style="${escapeAttribute(styleText(iframeStyle))}"`);

  return `<div class="${escapeAttribute(classes)}" style="${escapeAttribute(outerStyle)}"><iframe ${iframeAttributes.join(' ')}></iframe></div>`;
}

function articleLinkNodes(value) {
  const regex = /@([\w/-]+\.md)/g;
  const nodes = [];
  let lastIndex = 0;
  let match;
  while ((match = regex.exec(value)) !== null) {
    if (match.index > lastIndex) {
      nodes.push({ type: 'text', value: value.slice(lastIndex, match.index) });
    }
    const slug = match[1].split('/').map((part) => part.replace(/\.md$/, '')).join('/');
    nodes.push({
      type: 'link',
      url: `/book/${slug}`,
      data: { hProperties: { className: ['article-link'] } },
      children: [{ type: 'text', value: articleTitles.get(slug) ?? slug }],
    });
    lastIndex = regex.lastIndex;
  }
  if (lastIndex < value.length) nodes.push({ type: 'text', value: value.slice(lastIndex) });
  return nodes.length ? nodes : null;
}

function sourceFile(file) {
  let filename = file.path ?? file.history?.[0] ?? '';
  if (filename.startsWith('file://')) filename = fileURLToPath(filename);
  return path.relative(bookContentDirectory, filename).split(path.sep).join('/');
}

export function remarkBookContent() {
  return (tree, file) => {
    const markdownPath = sourceFile(file);
    const articleDirectory = path.posix.dirname(markdownPath);

    function transform(node, parent) {
      if (node.type === 'image') {
        node.type = 'html';
        node.value = makeImageHtml(node, articleDirectory);
        delete node.url;
        delete node.alt;
        delete node.title;
        return;
      }

      if (node.type === 'html' && typeof node.value === 'string' && /^\s*<iframe\b/i.test(node.value)) {
        node.value = makeIframeHtml(node.value);
        return;
      }

      if (node.type === 'link' && typeof node.url === 'string') {
        const legacyBookRoute = node.url.match(/^\/?#\/book\/(.+)$/);
        if (legacyBookRoute) {
          const target = legacyBookRoute[1].split('/').map((part) => part.replace(/\.md$/, '')).join('/');
          node.url = `/book/${target}`;
          return;
        }

        if (node.url.startsWith('/book/') && node.url.endsWith('.md')) {
          node.url = `/book/${node.url.slice('/book/'.length).split('/').map((part) => part.replace(/\.md$/, '')).join('/')}`;
          return;
        }

        const parsed = parseMediaUrl(node.url);
        if (!parsed.external && !parsed.path.startsWith('/')) {
          const targetPath = path.posix.normalize(path.posix.join(articleDirectory, parsed.path));
          if (targetPath.endsWith('.md')) {
            node.url = `/book/${targetPath.split('/').map((part) => part.replace(/\.md$/, '')).join('/')}`;
          } else {
            node.url = `/book/${targetPath}${node.url.includes('?') ? `?${node.url.slice(node.url.lastIndexOf('?') + 1)}` : ''}`;
          }
        }
      }

      if (node.type === 'text' && parent?.children) {
        const replacement = articleLinkNodes(node.value);
        if (replacement) {
          const index = parent.children.indexOf(node);
          parent.children.splice(index, 1, ...replacement);
          return;
        }
      }

      if (Array.isArray(node.children)) {
        for (const child of [...node.children]) transform(child, node);
      }
    }

    transform(tree, undefined);
  };
}
