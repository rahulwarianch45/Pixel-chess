export const MONDIAD_BANNER_SCRIPT_ID = 'mondiad-banner-script';
export const MONDIAD_BANNER_SCRIPT_SRC = 'https://ss.hokmnd.com/banner.js';

export function getMondiadHeadScript(): HTMLScriptElement | null {
  return (
    (document.getElementById(MONDIAD_BANNER_SCRIPT_ID) as HTMLScriptElement | null) ??
    document.head.querySelector<HTMLScriptElement>(`script[src="${MONDIAD_BANNER_SCRIPT_SRC}"]`)
  );
}

export function hasScriptFinishedResourceLoad(script: HTMLScriptElement): boolean {
  if (script.dataset.mndState === 'loaded' || script.dataset.mndState === 'error') {
    return true;
  }
  if (typeof performance !== 'undefined' && typeof performance.getEntriesByName === 'function') {
    const entries = performance.getEntriesByName(script.src, 'resource');
    if (entries.length > 0) {
      const latest = entries[entries.length - 1] as PerformanceResourceTiming;
      if (latest.responseEnd > 0) {
        return true;
      }
    }
  }
  return false;
}

export function countZoneNetworkRequests(zoneId: string): number {
  if (typeof performance === 'undefined' || typeof performance.getEntriesByType !== 'function') {
    return 0;
  }
  const needle = `klmmnd.com/v1/${zoneId}`;
  const entries = performance.getEntriesByType('resource');
  let count = 0;
  for (let i = 0; i < entries.length; i += 1) {
    if (entries[i].name.includes(needle)) count += 1;
  }
  return count;
}

export interface ParsedElementCode {
  /** Whether the pasted snippet explicitly included at least one <script> tag. */
  hasScript: boolean;
  /** Non-script DOM nodes cloned and appended to the slot container. */
  scripts: Array<{ attrs: Array<{ name: string; value: string }>; inlineCode: string }>;
}

/**
 * Safely mounts Mondiad Element code into a container element:
 * - Clears previous innerHTML first so React Strict Mode / view switches never duplicate.
 * - Parses HTML via DOMParser so non-script nodes (like <div data-mndbanid="...">) are appended cleanly.
 * - Extracts any <script> tags so callers can append real DOM <script> elements via
 *   document.createElement('script') instead of relying on innerHTML / dangerouslySetInnerHTML.
 */
export function mountMondiadMarkup(
  container: HTMLElement,
  zoneId: string,
  elementCode?: string
): ParsedElementCode {
  container.innerHTML = '';

  const fallbackMarkup = `<div data-mndbanid="${zoneId}"></div>`;
  const sourceMarkup = elementCode && elementCode.trim().length > 0 ? elementCode : fallbackMarkup;

  const parser = new DOMParser();
  const doc = parser.parseFromString(sourceMarkup, 'text/html');
  const scripts: ParsedElementCode['scripts'] = [];

  const nodes = Array.from(doc.body.childNodes);
  let appendedDiv = false;

  for (const node of nodes) {
    if (node.nodeType === Node.ELEMENT_NODE) {
      const el = node as Element;
      if (el.tagName.toLowerCase() === 'script') {
        const attrs: Array<{ name: string; value: string }> = [];
        for (const attr of Array.from(el.attributes)) {
          attrs.push({ name: attr.name, value: attr.value });
        }
        scripts.push({ attrs, inlineCode: el.textContent ?? '' });
        continue;
      }
      if (el.hasAttribute('data-mndbanid') || el.querySelector('[data-mndbanid]')) {
        appendedDiv = true;
      }
      container.appendChild(document.importNode(el, true));
    }
  }

  // Also capture any <script> that DOMParser may have hoisted into <head>
  for (const headScript of Array.from(doc.head.querySelectorAll('script'))) {
    const attrs: Array<{ name: string; value: string }> = [];
    for (const attr of Array.from(headScript.attributes)) {
      attrs.push({ name: attr.name, value: attr.value });
    }
    scripts.push({ attrs, inlineCode: headScript.textContent ?? '' });
  }

  if (!appendedDiv) {
    const zoneEl = document.createElement('div');
    zoneEl.setAttribute('data-mndbanid', zoneId);
    container.appendChild(zoneEl);
  }

  return {
    hasScript: scripts.length > 0,
    scripts,
  };
}

/**
 * Creates a real executable DOM <script> element from a parsed script spec.
 */
export function createExecutableScript(
  spec: { attrs: Array<{ name: string; value: string }>; inlineCode: string },
  loaderAttrName: string,
  loaderAttrValue: string
): HTMLScriptElement {
  const script = document.createElement('script');
  for (const { name, value } of spec.attrs) {
    if (name.toLowerCase() === 'async') {
      script.async = true;
    } else if (name.toLowerCase() === 'defer') {
      script.defer = true;
    } else {
      script.setAttribute(name, value);
    }
  }
  if (!spec.attrs.some((a) => a.name.toLowerCase() === 'async')) {
    script.async = true;
  }
  script.setAttribute(loaderAttrName, loaderAttrValue);
  if (spec.inlineCode.trim().length > 0 && !script.src) {
    script.textContent = spec.inlineCode;
  }
  return script;
}
