export const PLACEHOLDER_AVATAR = 'data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%2236%22%20height%3D%2236%22%3E%3Crect%20width%3D%2236%22%20height%3D%2236%22%20fill%3D%22%23808080%22%2F%3E%3C%2Fsvg%3E';

export function escapeHtml(value: string): string {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function sanitizeUrl(url: string | undefined | null): string {
  if (!url) return '';
  try {
    const parsed = new URL(url, window.location.href);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') return parsed.href;
  } catch {}
  return '';
}

export function formatDate(dateStr: string | undefined | null): string {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => n.toString().padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function normalizePageUrl(url: string): string {
  try {
    const u = new URL(url);
    u.hash = '';
    if (!u.pathname.endsWith('/') && !u.pathname.split('/').pop()!.includes('.')) {
      u.pathname += '/';
    }
    return u.toString();
  } catch {
    return url.replace(/#.*$/, '');
  }
}

export function sanitizeHtml(html: string | undefined | null): string {
  if (!html) return '';

  const template = document.createElement('template');
  template.innerHTML = html;

  const allowedTags = new Set([
    'A', 'P', 'BR', 'EM', 'STRONG', 'B', 'I', 'BLOCKQUOTE', 'CODE', 'PRE',
    'UL', 'OL', 'LI', 'DEL', 'INS', 'SUB', 'SUP', 'MARK',
  ]);
  const allowedAttrs: Record<string, Set<string>> = {
    A: new Set(['href', 'title', 'class']),
  };

  function cleanNode(node: Node): void {
    if (node.nodeType === Node.TEXT_NODE) return;

    if (node.nodeType !== Node.ELEMENT_NODE) {
      node.remove();
      return;
    }

    const element = node as HTMLElement;
    const tag = element.tagName;
    if (!allowedTags.has(tag)) {
      const parent = element.parentNode;
      if (!parent) return;
      while (element.firstChild) parent.insertBefore(element.firstChild, element);
      parent.removeChild(element);
      return;
    }

    Array.from(element.attributes).forEach((attr) => {
      const name = attr.name.toLowerCase();
      const perTag = allowedAttrs[tag];
      if (!perTag?.has(name)) {
        element.removeAttribute(attr.name);
        return;
      }

      if (tag === 'A' && name === 'href') {
        const safeHref = sanitizeUrl(attr.value);
        if (!safeHref) {
          element.removeAttribute(attr.name);
          return;
        }
        element.setAttribute('href', safeHref);
        element.setAttribute('target', '_blank');
        element.setAttribute('rel', 'nofollow noopener noreferrer');
      }
    });

    Array.from(element.childNodes).forEach(cleanNode);
  }

  Array.from(template.content.childNodes).forEach(cleanNode);
  template.content.querySelectorAll('a:not([href])').forEach((a) => {
    const parent = a.parentNode;
    if (!parent) return;
    while (a.firstChild) parent.insertBefore(a.firstChild, a);
    parent.removeChild(a);
  });

  return template.innerHTML.trim();
}

export function renderLoading(message: string): string {
  return `<div class="l3on-loading">${escapeHtml(message)}</div>`;
}

export function renderEmpty(message: string): string {
  return `<div class="l3on-empty">${escapeHtml(message)}</div>`;
}

export function renderError(message: string): string {
  return `<div class="l3on-error">${escapeHtml(message)}</div>`;
}

export function renderRetryError(message: string, retryAttr: string): string {
  return `<div class="l3on-error"><span>${escapeHtml(message)}</span> <button type="button" class="l3on-help-btn" ${retryAttr}>重试</button></div>`;
}

export interface CustomEmoji {
  shortcode: string;
  url: string;
  static_url?: string;
}

/**
 * Replace :shortcode: with the instance's custom emoji image.
 * Takes sanitized HTML (or escaped text) and only touches text nodes outside code / pre,
 * so shortcodes in code stay as text. `no-view` keeps the blog lightbox away from them.
 */
export function emojify(html: string, emojis: CustomEmoji[] | undefined | null): string {
  if (!html || !emojis?.length) return html;
  const map = new Map<string, CustomEmoji>();
  for (const e of emojis) {
    if (e?.shortcode && sanitizeUrl(e.url)) map.set(e.shortcode, e);
  }
  if (!map.size || !/:[\w+-]+:/.test(html)) return html;

  const template = document.createElement('template');
  template.innerHTML = html;
  const walker = document.createTreeWalker(template.content, NodeFilter.SHOW_TEXT);
  const texts: Text[] = [];
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    if (!(n.parentElement?.closest('code, pre'))) texts.push(n as Text);
  }

  const pattern = /:([\w+-]+):/g;
  for (const text of texts) {
    const value = text.data;
    if (!pattern.test(value)) continue;
    pattern.lastIndex = 0;
    const frag = document.createDocumentFragment();
    let last = 0;
    for (let m = pattern.exec(value); m; m = pattern.exec(value)) {
      const emoji = map.get(m[1]);
      if (!emoji) continue;
      if (m.index > last) frag.append(value.slice(last, m.index));
      frag.append(emojiNode(emoji));
      last = m.index + m[0].length;
    }
    if (last === 0) continue;
    if (last < value.length) frag.append(value.slice(last));
    text.replaceWith(frag);
  }
  return template.innerHTML;
}

function emojiNode(emoji: CustomEmoji): HTMLElement {
  const img = document.createElement('img');
  img.className = 'l3on-emoji';
  img.src = sanitizeUrl(emoji.url);
  img.alt = `:${emoji.shortcode}:`;
  img.title = `:${emoji.shortcode}:`;
  img.loading = 'lazy';
  img.decoding = 'async';
  img.setAttribute('no-view', '');
  const still = sanitizeUrl(emoji.static_url);
  if (!still || still === img.src) return img;
  // Animated emoji: show the still frame when the reader asks for reduced motion.
  const picture = document.createElement('picture');
  const source = document.createElement('source');
  source.media = '(prefers-reduced-motion: reduce)';
  source.srcset = still;
  picture.append(source, img);
  return picture;
}
