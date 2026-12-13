import { formatInr } from './currency';
import { formatEventDate } from './dateFormat';
import { resolveEventImage } from './eventMedia';

/**
 * Public booking souvenir metadata for display / download / share.
 * Includes booking reference (EH-{id}), status, and INR total.
 * Never include JWT tokens, passwords, emails, or user account IDs.
 */
export interface ShareableTicketData {
  eventName: string;
  category: string;
  venue: string;
  eventDateTime: string;
  ticketCount: number;
  bookingReference?: string;
  status?: 'confirmed' | 'cancelled' | string;
  totalPrice?: number;
  coverImageUrl?: string | null;
}

export type ShareOutcome = 'shared' | 'cancelled' | 'unsupported' | 'error';
export type SaveTicketOutcome =
  | 'saved'
  | 'shared'
  | 'opened'
  | 'unsupported'
  | 'error'
  | 'busy'
  | 'cancelled';

export function buildBookingReference(bookingId: number): string {
  return `EH-${bookingId}`;
}

export function createShareableTicketData(input: {
  eventName: string;
  category: string;
  venue: string;
  eventDateTime: string;
  ticketCount: number;
  bookingId: number;
  status: string;
  totalPrice: number;
  coverImageUrl?: string | null;
}): ShareableTicketData {
  return {
    eventName: input.eventName,
    category: input.category,
    venue: input.venue,
    eventDateTime: input.eventDateTime,
    ticketCount: input.ticketCount,
    bookingReference: buildBookingReference(input.bookingId),
    status: input.status,
    totalPrice: input.totalPrice,
    coverImageUrl: input.coverImageUrl ?? null,
  };
}

export function buildShareableTicketText(data: ShareableTicketData): string {
  const seatLabel = `${data.ticketCount} ${data.ticketCount === 1 ? 'ticket' : 'tickets'}`;
  const formattedDate = formatEventDate(data.eventDateTime);
  const lines = [
    `I'm going to ${data.eventName}!`,
    `Category: ${data.category}`,
    `Venue: ${data.venue}`,
    `Date & Time: ${formattedDate}`,
    `Reserved: ${seatLabel}`,
  ];

  if (data.bookingReference) {
    lines.push(`Booking reference: ${data.bookingReference}`);
  }
  if (data.status) {
    lines.push(`Status: ${data.status}`);
  }
  if (typeof data.totalPrice === 'number' && Number.isFinite(data.totalPrice)) {
    lines.push(`Total: ${formatInr(data.totalPrice)}`);
  }

  lines.push(
    '',
    'Booked with EventHub — Booking souvenir & summary (not a transferable admission ticket).'
  );

  return lines.join('\n');
}

export function buildWhatsAppShareUrl(data: ShareableTicketData): string {
  const text = buildShareableTicketText(data);
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

export function createTicketSaveLock() {
  let locked = false;

  return {
    isLocked(): boolean {
      return locked;
    },
    async run(task: () => Promise<SaveTicketOutcome>): Promise<SaveTicketOutcome> {
      if (locked) {
        return 'busy';
      }
      locked = true;
      try {
        return await task();
      } finally {
        locked = false;
      }
    },
  };
}

function loadCorsImage(url: string, timeoutMs = 4500): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    if (typeof Image === 'undefined') {
      resolve(null);
      return;
    }

    const img = new Image();
    img.crossOrigin = 'anonymous';

    let settled = false;
    const finish = (result: HTMLImageElement | null) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      resolve(result);
    };

    const timer = window.setTimeout(() => finish(null), timeoutMs);
    img.onload = () => finish(img);
    img.onerror = () => finish(null);
    img.src = url;
  });
}

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const words = text.trim().split(/\s+/);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth || !current) {
      current = candidate;
    } else {
      lines.push(current);
      current = word;
      if (lines.length === maxLines - 1) {
        break;
      }
    }
  }

  if (current) {
    lines.push(current);
  }

  const usedWordCount = lines.join(' ').split(/\s+/).length;
  if (usedWordCount < words.length && lines.length > 0) {
    let lastLine = lines[lines.length - 1];
    while (ctx.measureText(`${lastLine}...`).width > maxWidth && lastLine.length > 4) {
      lastLine = lastLine.slice(0, -1).trimEnd();
    }
    lines[lines.length - 1] = `${lastLine}...`;
  }

  return lines.slice(0, maxLines);
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

async function waitForFonts(): Promise<void> {
  try {
    const fonts = (document as Document & { fonts?: FontFaceSet }).fonts;
    if (fonts?.ready) {
      await Promise.race([
        fonts.ready,
        new Promise<void>((resolve) => {
          window.setTimeout(resolve, 1200);
        }),
      ]);
    }
  } catch {
    // Font loading is best-effort; system fallbacks still render.
  }
}

/**
 * High-resolution (1200x780) shareable ticket souvenir PNG.
 * Waits for fonts; CORS image failures fall back to the teal gradient panel.
 */
export async function renderTicketSouvenirToCanvas(
  data: ShareableTicketData,
  options?: { imageUrl?: string }
): Promise<string | null> {
  if (typeof document === 'undefined') {
    return null;
  }

  try {
    await waitForFonts();

    const canvas = document.createElement('canvas');
    const width = 1200;
    const height = 780;
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return null;
    }

    const media = resolveEventImage(data.category, data.coverImageUrl);
    const photoUrl = options?.imageUrl ?? media.src;
    const frameX = 36;
    const frameY = 36;
    const frameW = width - 72;
    const frameH = height - 72;
    const photoWidth = 460;
    const photoBottom = frameY + frameH;

    ctx.fillStyle = '#F7F3EC';
    ctx.fillRect(0, 0, width, height);

    ctx.save();
    drawRoundedRect(ctx, frameX, frameY, frameW, frameH, 28);
    ctx.fillStyle = '#FFFCF7';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = 'rgba(18, 19, 22, 0.12)';
    ctx.stroke();
    ctx.clip();

    const fallbackGrad = ctx.createLinearGradient(frameX, frameY, frameX + photoWidth, photoBottom);
    fallbackGrad.addColorStop(0, '#0D5C63');
    fallbackGrad.addColorStop(0.55, '#121316');
    fallbackGrad.addColorStop(1, '#09494F');
    ctx.fillStyle = fallbackGrad;
    ctx.fillRect(frameX, frameY, photoWidth, frameH);

    const loadedImg = await loadCorsImage(photoUrl);
    if (loadedImg) {
      try {
        const boxRatio = photoWidth / frameH;
        const imgRatio = loadedImg.width / Math.max(loadedImg.height, 1);
        let drawW = photoWidth;
        let drawH = frameH;
        let offsetX = frameX;
        let offsetY = frameY;

        if (imgRatio > boxRatio) {
          drawH = frameH;
          drawW = drawH * imgRatio;
          offsetX = frameX - (drawW - photoWidth) / 2;
        } else {
          drawW = photoWidth;
          drawH = drawW / imgRatio;
          offsetY = frameY - (drawH - frameH) / 2;
        }

        ctx.save();
        ctx.beginPath();
        ctx.rect(frameX, frameY, photoWidth, frameH);
        ctx.clip();
        ctx.drawImage(loadedImg, offsetX, offsetY, drawW, drawH);
        ctx.restore();
      } catch {
        // Gradient already painted
      }
    }

    const photoOverlay = ctx.createLinearGradient(frameX, frameY, frameX, photoBottom);
    photoOverlay.addColorStop(0, 'rgba(18, 19, 22, 0.35)');
    photoOverlay.addColorStop(0.6, 'rgba(18, 19, 22, 0.12)');
    photoOverlay.addColorStop(1, 'rgba(18, 19, 22, 0.65)');
    ctx.fillStyle = photoOverlay;
    ctx.fillRect(frameX, frameY, photoWidth, frameH);

    ctx.font = '600 18px "DM Sans", system-ui, sans-serif';
    const catWidth = Math.min(ctx.measureText(data.category).width + 36, 360);
    drawRoundedRect(ctx, 68, 68, catWidth, 40, 20);
    ctx.fillStyle = '#FFFCF7';
    ctx.fill();
    ctx.fillStyle = '#121316';
    ctx.textBaseline = 'middle';
    ctx.fillText(data.category, 86, 88);

    ctx.font = '600 16px "DM Sans", system-ui, sans-serif';
    ctx.fillStyle = '#FFFCF7';
    ctx.fillText('Live Event Souvenir', 68, photoBottom - 48);

    const panelX = 536;
    const panelMaxW = 580;

    drawRoundedRect(ctx, panelX, 72, 42, 42, 8);
    ctx.fillStyle = '#121316';
    ctx.fill();
    ctx.fillStyle = '#68C6CE';
    ctx.fillRect(panelX + 10, 91, 12, 4);
    ctx.beginPath();
    ctx.arc(panelX + 30, 93, 3.5, 0, Math.PI * 2);
    ctx.fillStyle = '#0D5C63';
    ctx.fill();

    ctx.font = '700 28px "DM Sans", system-ui, sans-serif';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#121316';
    ctx.fillText('Event', panelX + 54, 93);
    const eventWordW = ctx.measureText('Event').width;
    ctx.fillStyle = '#0D5C63';
    ctx.fillText('Hub', panelX + 54 + eventWordW, 93);

    ctx.font = '400 42px "Anton", "DM Sans", system-ui, sans-serif';
    ctx.fillStyle = '#121316';
    ctx.textBaseline = 'top';
    const titleLines = wrapCanvasText(ctx, data.eventName.toUpperCase(), panelMaxW, 2);
    titleLines.forEach((line, idx) => {
      ctx.fillText(line, panelX, 138 + idx * 48);
    });

    const metaStartY = titleLines.length > 1 ? 250 : 214;
    ctx.strokeStyle = 'rgba(18, 19, 22, 0.1)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(panelX, metaStartY);
    ctx.lineTo(panelX + panelMaxW, metaStartY);
    ctx.stroke();

    const formattedDate = formatEventDate(data.eventDateTime);
    const seatLabel = `${data.ticketCount} ${data.ticketCount === 1 ? 'Ticket' : 'Tickets'} Reserved`;

    const drawMetaRow = (label: string, value: string, y: number) => {
      ctx.font = '500 15px "DM Sans", system-ui, sans-serif';
      ctx.fillStyle = '#555861';
      ctx.textBaseline = 'top';
      ctx.fillText(label, panelX, y);

      ctx.font = '600 20px "DM Sans", system-ui, sans-serif';
      ctx.fillStyle = '#121316';
      const valLines = wrapCanvasText(ctx, value, panelMaxW, 2);
      valLines.forEach((line, idx) => {
        ctx.fillText(line, panelX, y + 22 + idx * 24);
      });
      return 22 + valLines.length * 24 + 18;
    };

    let cursorY = metaStartY + 20;
    cursorY += drawMetaRow('Venue', data.venue, cursorY);
    cursorY += drawMetaRow('Date & Time', formattedDate, cursorY);
    if (data.bookingReference) {
      cursorY += drawMetaRow('Booking reference', data.bookingReference, cursorY);
    }
    if (data.status) {
      cursorY += drawMetaRow('Status', data.status, cursorY);
    }
    if (typeof data.totalPrice === 'number' && Number.isFinite(data.totalPrice)) {
      cursorY += drawMetaRow('Total amount', formatInr(data.totalPrice), cursorY);
    }

    drawRoundedRect(ctx, panelX, cursorY, Math.min(280, panelMaxW), 42, 8);
    ctx.fillStyle = '#0D5C63';
    ctx.fill();
    ctx.font = '600 17px "DM Sans", system-ui, sans-serif';
    ctx.fillStyle = '#FFFCF7';
    ctx.textBaseline = 'middle';
    ctx.fillText(seatLabel, panelX + 18, cursorY + 21);

    ctx.font = '500 14px "DM Sans", system-ui, sans-serif';
    ctx.fillStyle = '#555861';
    ctx.textBaseline = 'bottom';
    ctx.fillText(
      'Booking souvenir & summary — not a transferable admission ticket.',
      panelX,
      photoBottom - 24
    );

    ctx.restore();

    try {
      return canvas.toDataURL('image/png');
    } catch {
      return null;
    }
  } catch {
    return null;
  }
}

function slugifyFileName(name: string): string {
  const cleaned = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return cleaned || 'eventhub-ticket-souvenir';
}

async function dataUrlToBlob(dataUrl: string): Promise<Blob | null> {
  try {
    const response = await fetch(dataUrl);
    return await response.blob();
  } catch {
    try {
      const comma = dataUrl.indexOf(',');
      if (comma < 0) {
        return null;
      }
      const mimeMatch = /^data:([^;]+);base64,/i.exec(dataUrl.slice(0, comma + 1));
      const mime = mimeMatch?.[1] ?? 'image/png';
      const binary = atob(dataUrl.slice(comma + 1));
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i += 1) {
        bytes[i] = binary.charCodeAt(i);
      }
      return new Blob([bytes], { type: mime });
    } catch {
      return null;
    }
  }
}

async function dataUrlToPngFile(dataUrl: string, eventName: string): Promise<File | null> {
  if (typeof File === 'undefined') {
    return null;
  }
  const blob = await dataUrlToBlob(dataUrl);
  if (!blob) {
    return null;
  }
  try {
    return new File([blob], `${slugifyFileName(eventName)}-souvenir.png`, {
      type: 'image/png',
    });
  } catch {
    return null;
  }
}

function tryAnchorDownload(href: string, fileName: string): boolean {
  if (typeof document === 'undefined') {
    return false;
  }
  try {
    const link = document.createElement('a');
    link.href = href;
    link.download = fileName;
    link.rel = 'noopener';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    return true;
  } catch {
    return false;
  }
}

function isMobileLikeUserAgent(): boolean {
  if (typeof navigator === 'undefined') {
    return false;
  }
  return /iPhone|iPad|iPod|Android/i.test(navigator.userAgent);
}

export interface SaveTicketOptions {
  preferShareFallback?: boolean;
}

/**
 * Mobile-safe ticket save: Blob download → Web Share file → open tab / unsupported.
 */
export async function saveTicketImage(
  dataUrl: string | null,
  data: ShareableTicketData,
  options: SaveTicketOptions = {}
): Promise<SaveTicketOutcome> {
  if (!dataUrl) {
    return 'error';
  }

  const fileName = `${slugifyFileName(data.eventName)}-souvenir.png`;
  const preferShare =
    options.preferShareFallback === true ||
    (typeof options.preferShareFallback !== 'boolean' && isMobileLikeUserAgent());

  let objectUrl: string | null = null;
  let blob: Blob | null = null;

  try {
    blob = await dataUrlToBlob(dataUrl);
    if (blob && typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
      objectUrl = URL.createObjectURL(blob);
    }
  } catch {
    blob = null;
  }

  const attemptDownload = (): boolean => {
    const href = objectUrl ?? dataUrl;
    return tryAnchorDownload(href, fileName);
  };

  if (!preferShare) {
    try {
      if (attemptDownload()) {
        return 'saved';
      }
    } catch {
      // Fall through to share / open paths
    }
  } else {
    // Still try download first on desktop-like environments; mobile often ignores it.
    try {
      attemptDownload();
    } catch {
      // ignore and continue to share
    }
  }

  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      const file = await dataUrlToPngFile(dataUrl, data.eventName);
      const shareText = buildShareableTicketText(data);
      const shareTitle = `${data.eventName} — EventHub`;

      if (file && typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })) {
        await navigator.share({
          title: shareTitle,
          text: shareText,
          files: [file],
        });
        return 'shared';
      }

      if (preferShare) {
        await navigator.share({
          title: shareTitle,
          text: shareText,
        });
        return 'shared';
      }
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') {
        return 'cancelled';
      }
      if (
        typeof error === 'object' &&
        error !== null &&
        'name' in error &&
        (error as { name?: string }).name === 'AbortError'
      ) {
        return 'cancelled';
      }
      // Continue to open / unsupported
    }
  }

  if (objectUrl && typeof window !== 'undefined' && typeof window.open === 'function') {
    try {
      const opened = window.open(objectUrl, '_blank', 'noopener,noreferrer');
      if (opened) {
        return 'opened';
      }
    } catch {
      // ignore
    }
  }

  if (!objectUrl && !preferShare) {
    try {
      if (attemptDownload()) {
        return 'saved';
      }
    } catch {
      // ignore
    }
  }

  return typeof navigator !== 'undefined' && typeof navigator.share === 'function'
    ? 'error'
    : 'unsupported';
}

/** @deprecated Prefer saveTicketImage for mobile-compatible outcomes. */
export function downloadTicketSouvenirPng(dataUrl: string | null, eventName: string): boolean {
  if (!dataUrl || typeof document === 'undefined') {
    return false;
  }

  try {
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = `${slugifyFileName(eventName)}-souvenir.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    return true;
  } catch {
    return false;
  }
}

export async function shareTicketSouvenir(
  data: ShareableTicketData,
  dataUrl: string | null
): Promise<ShareOutcome> {
  if (typeof navigator === 'undefined' || typeof navigator.share !== 'function') {
    return 'unsupported';
  }

  const shareText = buildShareableTicketText(data);
  const shareTitle = `${data.eventName} — EventHub`;

  try {
    if (dataUrl && typeof navigator.canShare === 'function') {
      const file = await dataUrlToPngFile(dataUrl, data.eventName);
      if (file && navigator.canShare({ files: [file] })) {
        await navigator.share({
          title: shareTitle,
          text: shareText,
          files: [file],
        });
        return 'shared';
      }
    }

    await navigator.share({
      title: shareTitle,
      text: shareText,
    });
    return 'shared';
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') {
      return 'cancelled';
    }
    if (
      typeof error === 'object' &&
      error !== null &&
      'name' in error &&
      (error as { name?: string }).name === 'AbortError'
    ) {
      return 'cancelled';
    }
    return 'error';
  }
}

export async function copyTicketDetails(data: ShareableTicketData): Promise<boolean> {
  const text = buildShareableTicketText(data);

  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall through
  }

  try {
    if (typeof document === 'undefined') {
      return false;
    }
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', 'true');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

export function describeSaveTicketOutcome(outcome: SaveTicketOutcome): {
  type: 'success' | 'info' | 'error';
  text: string;
} {
  switch (outcome) {
    case 'saved':
      return { type: 'success', text: 'Ticket souvenir saved as PNG.' };
    case 'shared':
      return {
        type: 'success',
        text: 'Opened the share sheet so you can save or send your ticket.',
      };
    case 'opened':
      return {
        type: 'info',
        text: 'Opened the ticket image. Use your browser Save Image option if needed.',
      };
    case 'busy':
      return { type: 'info', text: 'Ticket save already in progress. Please wait.' };
    case 'cancelled':
      return { type: 'info', text: 'Save or share was cancelled.' };
    case 'unsupported':
      return {
        type: 'error',
        text: 'Saving images is unavailable in this browser. Copy details or use WhatsApp instead.',
      };
    case 'error':
    default:
      return {
        type: 'error',
        text: 'Could not save the ticket image. Try Share Ticket or Copy Details.',
      };
  }
}
