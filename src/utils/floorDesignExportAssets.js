/**
 * Makes an exported floor-design SVG self-contained. The preview keeps plain URLs,
 * but a downloaded file, and an SVG rasterized through `Image`, cannot fetch anything.
 */

export const FLOOR_DESIGN_ASSET_ERROR_MESSAGE = '無法載入桌次圖底圖，尚未下載任何檔案。請確認網路連線後再試一次。';

const ASSET_TIMEOUT_MS = 60_000;

const IMAGE_SIGNATURES = [
  { type: 'image/png', bytes: [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] },
  { type: 'image/jpeg', bytes: [0xff, 0xd8, 0xff] },
  { type: 'image/gif', bytes: [0x47, 0x49, 0x46, 0x38] },
  { type: 'image/webp', bytes: [0x52, 0x49, 0x46, 0x46] },
];

const XML_ENTITIES = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'" };

// Successful loads only; in-flight requests are shared and dropped again if they fail.
const dataUrlCache = new Map();

export class FloorDesignAssetError extends Error {
  constructor(url, cause) {
    super(`Floor design asset could not be loaded: ${url}`, { cause });
    this.name = 'FloorDesignAssetError';
    this.userMessage = FLOOR_DESIGN_ASSET_ERROR_MESSAGE;
  }
}

export async function inlineFloorDesignSvgAssets(svg, { fetchImpl } = {}) {
  const urls = new Set();
  mapSvgResourceUrls(svg, url => {
    urls.add(url);
    return url;
  });

  const dataUrls = new Map(await Promise.all(
    [...urls].map(async url => [url, await loadImageDataUrl(url, fetchImpl)])
  ));

  return mapSvgResourceUrls(svg, url => dataUrls.get(url));
}

/**
 * Visits external references in real markup only (`href` attributes and CSS `url()`
 * inside style blocks or style attributes), never in guest or table text.
 */
function mapSvgResourceUrls(svg, replace) {
  const isExternal = value => value && !/^(data:|#)/i.test(value);
  const mapCss = css => css.replace(
    /url\(\s*(['"]?)([^'")]*)\1\s*\)/g,
    (match, quote, url) => (isExternal(url) ? `url(${quote}${replace(url)}${quote})` : match)
  );

  return svg.replace(
    /(<style[^>]*>)([\s\S]*?)(<\/style>)|<[^>]+>/g,
    (match, styleOpen, css, styleClose) => {
      if (styleOpen) return `${styleOpen}${mapCss(css)}${styleClose}`;

      return match
        .replace(/(\s(?:xlink:)?href=")([^"]*)(")/g, (attribute, open, url, close) => (
          isExternal(url) ? `${open}${replace(url)}${close}` : attribute
        ))
        .replace(/(\sstyle=")([^"]*)(")/g, (attribute, open, style, close) => `${open}${mapCss(style)}${close}`);
    }
  );
}

function loadImageDataUrl(escapedUrl, fetchImpl = globalThis.fetch) {
  const url = escapedUrl.replace(/&(?:amp|lt|gt|quot|#39);/g, entity => XML_ENTITIES[entity]);
  let pending = dataUrlCache.get(url);

  if (!pending) {
    pending = fetchImageDataUrl(url, fetchImpl).catch(error => {
      dataUrlCache.delete(url);
      throw new FloorDesignAssetError(url, error);
    });
    dataUrlCache.set(url, pending);
  }

  return pending;
}

async function fetchImageDataUrl(url, fetchImpl) {
  const response = await fetchImpl(url, { signal: globalThis.AbortSignal?.timeout?.(ASSET_TIMEOUT_MS) });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);

  const contentType = response.headers.get('content-type');
  if (contentType && !/^image\//i.test(contentType)) {
    throw new Error(`Unexpected content type: ${contentType}`);
  }

  const bytes = new Uint8Array(await response.arrayBuffer());
  // A static host can answer a missing file with an HTML page and any header.
  const signature = IMAGE_SIGNATURES.find(item => item.bytes.every((byte, index) => bytes[index] === byte));
  if (!signature) throw new Error('Response is not an image');

  if (typeof createImageBitmap === 'function') {
    // Rejects truncated files that still start with a valid signature.
    (await createImageBitmap(new Blob([bytes], { type: signature.type }))).close();
  }

  return `data:${signature.type};base64,${toBase64(bytes)}`;
}

function toBase64(bytes) {
  const chunkSize = 0x8000;
  let binary = '';

  for (let index = 0; index < bytes.length; index += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(index, index + chunkSize));
  }

  return btoa(binary);
}
