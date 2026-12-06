import { parseOtpAuthUri } from '@web-authenticator/core/crypto/otpauthUri';
import { getStepSeconds } from '@web-authenticator/core/crypto/totp';
import type { EntryDraft } from './personalEntries';

export async function scanPageQr(): Promise<string | null> {
  const image = new Image();
  image.src = await chrome.tabs.captureVisibleTab(chrome.windows.WINDOW_ID_CURRENT, { format: 'png' });
  await image.decode();

  const canvas = document.createElement('canvas');
  canvas.width = image.naturalWidth;
  canvas.height = image.naturalHeight;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('canvas_unavailable');
  context.drawImage(image, 0, 0);
  const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
  const { default: jsQR } = await import('jsqr');
  return jsQR(pixels.data, pixels.width, pixels.height)?.data ?? null;
}

export function parsePageQr(data: string): EntryDraft {
  const { issuer, accountName, secret, type, counter, algorithm, digits, period } = parseOtpAuthUri(data);
  if (algorithm !== 'SHA1' || digits !== 6 || (type === 'totp' && period !== getStepSeconds()) ||
      (type === 'hotp' && !Number.isSafeInteger(counter))) {
    throw new Error('unsupported_otp_parameters');
  }
  const entry = { issuer, accountName, secret, type };
  return type === 'hotp' ? { ...entry, counter } : entry;
}
