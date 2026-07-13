// Offline QR generation (bundled `qrcode` lib — no network).

import QRCode from 'qrcode';

/** Data-URL PNG for the join link. Brand ink-on-gold-friendly dark modules. */
export function qrDataUrl(text, size = 512) {
  return QRCode.toDataURL(text, {
    width: size,
    margin: 1,
    errorCorrectionLevel: 'M',
    color: { dark: '#16113a', light: '#f7f5ff' },
  });
}
