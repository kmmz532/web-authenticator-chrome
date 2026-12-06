import { parseOtpAuthUri } from '@web-authenticator/core/crypto/otpauthUri';
import { getStepSeconds } from '@web-authenticator/core/crypto/totp';
import { QR_IMAGE_MAX_BYTES, QR_IMAGE_MAX_PIXELS } from '../config';
import type { EntryDraft } from './personalEntries';

async function decodeQr(source: string): Promise<string | null> {
  const image = new Image();
  image.src = source;
  await image.decode();
  if (image.naturalWidth * image.naturalHeight > QR_IMAGE_MAX_PIXELS) throw new Error('qr_image_too_large');

  const canvas = document.createElement('canvas');
  canvas.width = image.naturalWidth;
  canvas.height = image.naturalHeight;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('canvas_unavailable');
  context.fillStyle = '#fff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(image, 0, 0);
  const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
  const { default: jsQR } = await import('jsqr');
  return jsQR(pixels.data, pixels.width, pixels.height)?.data ?? null;
}

export async function scanPageQr(): Promise<string | null> {
  const screenshot = await chrome.tabs.captureVisibleTab(chrome.windows.WINDOW_ID_CURRENT, { format: 'png' });
  return decodeQr(screenshot);
}

export async function scanImageQr(file: File): Promise<string | null> {
  if (file.size > QR_IMAGE_MAX_BYTES) throw new Error('qr_image_too_large');
  const source = URL.createObjectURL(file);
  try {
    return await decodeQr(source);
  } finally {
    URL.revokeObjectURL(source);
  }
}

export function parseOtpQr(data: string): EntryDraft {
  const { issuer, accountName, secret, type, counter, algorithm, digits, period } = parseOtpAuthUri(data);
  if (algorithm !== 'SHA1' || digits !== 6 || (type === 'totp' && period !== getStepSeconds()) ||
      (type === 'hotp' && !Number.isSafeInteger(counter))) {
    throw new Error('unsupported_otp_parameters');
  }
  const entry = { issuer, accountName, secret, type };
  return type === 'hotp' ? { ...entry, counter } : entry;
}
