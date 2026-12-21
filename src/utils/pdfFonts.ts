import type { jsPDF } from 'jspdf';
import regularFontUrl from '../assets/fonts/PlusJakartaSans-Regular.ttf?url';
import semiBoldFontUrl from '../assets/fonts/PlusJakartaSans-SemiBold.ttf?url';
import boldFontUrl from '../assets/fonts/PlusJakartaSans-Bold.ttf?url';
import extraBoldFontUrl from '../assets/fonts/PlusJakartaSans-ExtraBold.ttf?url';

export const PDF_FONT_FAMILY = 'PlusJakartaSans';
export const APP_FONT_FAMILY = '"Plus Jakarta Sans"';

let pdfFontsBase64Promise: Promise<{ regular: string; bold: string }> | null = null;
let canvasFontsReadyPromise: Promise<void> | null = null;

function uint8ToBase64(bytes: Uint8Array): string {
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

async function fontUrlToBase64(url: string): Promise<string> {
  if (url.startsWith('data:')) {
    const commaIdx = url.indexOf(',');
    if (commaIdx !== -1) {
      return url.slice(commaIdx + 1);
    }
  }
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Gagal memuat aset font (${response.status})`);
  }
  const buffer = await response.arrayBuffer();
  return uint8ToBase64(new Uint8Array(buffer));
}

async function loadPdfFontsBase64(): Promise<{ regular: string; bold: string }> {
  if (!pdfFontsBase64Promise) {
    pdfFontsBase64Promise = Promise.all([
      fontUrlToBase64(regularFontUrl),
      fontUrlToBase64(boldFontUrl),
    ])
      .then(([regular, bold]) => ({ regular, bold }))
      .catch((err) => {
        pdfFontsBase64Promise = null;
        throw err;
      });
  }
  return pdfFontsBase64Promise;
}

export async function registerAppFontInPdf(
  doc: jsPDF
): Promise<typeof PDF_FONT_FAMILY | 'helvetica'> {
  try {
    const { regular, bold } = await loadPdfFontsBase64();
    doc.addFileToVFS('PlusJakartaSans-Regular.ttf', regular);
    doc.addFont('PlusJakartaSans-Regular.ttf', PDF_FONT_FAMILY, 'normal');
    doc.addFileToVFS('PlusJakartaSans-Bold.ttf', bold);
    doc.addFont('PlusJakartaSans-Bold.ttf', PDF_FONT_FAMILY, 'bold');
    return PDF_FONT_FAMILY;
  } catch {
    return 'helvetica';
  }
}

export async function ensureAppFontForCanvas(): Promise<void> {
  if (typeof document === 'undefined' || !document.fonts) {
    return;
  }

  if (!canvasFontsReadyPromise) {
    canvasFontsReadyPromise = (async () => {
      try {
        const bundledWeights: Array<{ weight: string; url: string }> = [
          { weight: '400', url: regularFontUrl },
          { weight: '600', url: semiBoldFontUrl },
          { weight: '700', url: boldFontUrl },
          { weight: '800', url: extraBoldFontUrl },
        ];

        const loadChecks = await Promise.all(
          bundledWeights.map(async ({ weight, url }) => {
            try {
              const alreadyLoaded = Array.from(document.fonts).some(
                (face) =>
                  face.family.replace(/['"]/g, '').toLowerCase() ===
                    'plus jakarta sans' &&
                  face.weight === weight &&
                  face.status === 'loaded'
              );
              if (alreadyLoaded) return;

              if (typeof FontFace !== 'undefined') {
                const face = new FontFace(
                  'Plus Jakarta Sans',
                  `url(${url}) format("truetype")`,
                  { weight, style: 'normal' }
                );
                await face.load();
                document.fonts.add(face);
              }
            } catch {
              // Abaikan jika gagal memuat salah satu bobot; fallback ke font browser
            }
          })
        );

        void loadChecks;
        await document.fonts.load(`400 14px ${APP_FONT_FAMILY}`);
        await document.fonts.load(`700 20px ${APP_FONT_FAMILY}`);
        await document.fonts.load(`800 22px ${APP_FONT_FAMILY}`);
        await document.fonts.ready;
      } catch {
        // Fallback aman ke font sistem bila API FontFace tidak tersedia
      }
    })();
  }

  return canvasFontsReadyPromise;
}
