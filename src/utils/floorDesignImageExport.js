import { formatExportDate } from './exportShared.js';
import { isWeddingEvent } from './venueReports.js';
import { inlineFloorDesignSvgAssets } from './floorDesignExportAssets.js';
import { buildFloorDesignLayoutModel } from './floorDesignLayoutModel.js';
import { buildWeddingFloorDesignSvg } from './floorDesignSvgBuilder.js';
import { buildWeddingFloorLayoutModel } from './weddingFloorPrintLayout.js';

export const FLOOR_DESIGN_PNG_SIZE = {
  width: 2480,
  height: 3508,
};

// Revoking right after click() can cancel the download before the browser reads the blob.
const DOWNLOAD_URL_REVOKE_DELAY_MS = 60_000;

export function buildFloorDesignRasterSize(layoutModel) {
  const width = Number(layoutModel?.sourceCanvas?.width);
  const height = Number(layoutModel?.sourceCanvas?.height);

  return {
    width: Number.isFinite(width) && width > 0 ? Math.round(width) : FLOOR_DESIGN_PNG_SIZE.width,
    height: Number.isFinite(height) && height > 0 ? Math.round(height) : FLOOR_DESIGN_PNG_SIZE.height,
  };
}

export function buildFloorDesignFileNames(date = new Date(), eventType) {
  const exportDate = formatExportDate(date);
  const baseName = `${isWeddingEvent(eventType) ? '婚禮' : ''}桌次設計圖_${exportDate}`;

  return {
    baseName,
    png: `${baseName}.png`,
    svg: `${baseName}.svg`,
  };
}

export function buildFloorDesignSvgExport(state, options = {}) {
  const date = options.date ?? new Date();
  const layoutModel = options.layoutModel ?? buildFloorDesignLayoutModel(
    state,
    options.floorDesign ?? {}
  );
  const printModel = buildWeddingFloorLayoutModel(state, { ...options, date });
  const svg = buildWeddingFloorDesignSvg(layoutModel, {
    meta: printModel.meta,
    legendItems: printModel.legendItems,
    backgroundImageBaseUrl: options.backgroundImageBaseUrl,
    backgroundImageUrl: options.backgroundImageUrl,
    coupleNames: options.coupleNames,
  });

  return {
    svg,
    layoutModel,
    layoutSignature: layoutModel.layoutSignature,
    rasterSize: buildFloorDesignRasterSize(layoutModel),
    meta: printModel.meta,
    legendItems: printModel.legendItems,
    fileNames: buildFloorDesignFileNames(date, options.eventType),
  };
}

export function createFloorDesignSvgBlob(svg) {
  return new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
}

/**
 * The one path for downloadable files: embed external assets first, then serialize
 * or rasterize. Rejects without producing a file when an asset cannot be loaded.
 */
export async function createFloorDesignDownloadBlob(artifact, format, options = {}) {
  const svg = await inlineFloorDesignSvgAssets(artifact.svg, options);

  return format === 'png'
    ? renderFloorDesignPngBlob(svg, { size: artifact.rasterSize })
    : createFloorDesignSvgBlob(svg);
}

export function downloadFloorDesignBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;

  try {
    document.body.appendChild(anchor);
    anchor.click();
  } finally {
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), DOWNLOAD_URL_REVOKE_DELAY_MS);
  }
}

export function renderFloorDesignPngBlob(svg, options = {}) {
  const size = {
    ...FLOOR_DESIGN_PNG_SIZE,
    ...(options.size ?? {}),
  };
  const background = options.background ?? '#fffaf3';

  if (
    typeof document === 'undefined' ||
    typeof Image === 'undefined' ||
    typeof URL === 'undefined'
  ) {
    return Promise.reject(new Error('PNG export requires a browser environment'));
  }

  return new Promise((resolve, reject) => {
    const svgBlob = createFloorDesignSvgBlob(svg);
    const url = URL.createObjectURL(svgBlob);
    const image = new Image();

    image.onload = async () => {
      try {
        // Embedded images can still be decoding at load time (notably in WebKit).
        // Some engines reject decode() for SVG images that did load, so draw anyway.
        await image.decode?.().catch(() => {});

        const canvas = document.createElement('canvas');
        canvas.width = size.width;
        canvas.height = size.height;
        const ctx = canvas.getContext('2d');

        if (!ctx) {
          reject(new Error('Canvas 2D context is unavailable'));
          return;
        }

        ctx.fillStyle = background;
        ctx.fillRect(0, 0, size.width, size.height);
        ctx.drawImage(image, 0, 0, size.width, size.height);
        canvas.toBlob(
          blob => {
            if (!blob) {
              reject(new Error('Canvas PNG encoding failed'));
              return;
            }
            resolve(blob);
          },
          'image/png',
          1
        );
      } catch (err) {
        reject(err);
      } finally {
        URL.revokeObjectURL(url);
      }
    };

    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('SVG image could not be loaded for PNG export'));
    };

    image.src = url;
  });
}
