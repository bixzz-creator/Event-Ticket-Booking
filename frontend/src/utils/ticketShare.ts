import { formatEventDate } from './dateFormat';
import { getEventMedia } from './eventMedia';

/**
 * Strictly public event souvenir metadata.
 * Intentionally excludes booking IDs, user IDs, email addresses, JWT tokens,
 * and private account references so sensitive data can never leak into shared content.
 */
export interface ShareableTicketData {
  eventName: string;
  category: string;
  venue: string;
  eventDateTime: string;
  ticketCount: number;
}

export type ShareOutcome = 'shared' | 'cancelled' | 'unsupported' | 'error';

export function buildShareableTicketText(data: ShareableTicketData): string {
  const seatLabel = `${data.ticketCount} ${data.ticketCount === 1 ? 'ticket' : 'tickets'}`;
  const formattedDate = formatEventDate(data.eventDateTime);

  return [
    `I'm going to ${data.eventName}!`,
    `Category: ${data.category}`,
    `Venue: ${data.venue}`,
    `Date & Time: ${formattedDate}`,
    `Reserved: ${seatLabel}`,
    '',
    'Booked with EventHub — Booking souvenir & summary (not a transferable admission ticket).',
  ].join('\n');
}

export function buildWhatsAppShareUrl(data: ShareableTicketData): string {
  const text = buildShareableTicketText(data);
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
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

  // Handle remaining words if truncated on last line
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

/**
 * Generates a high-resolution (1200x630) shareable ticket souvenir PNG locally on HTML5 Canvas.
 * Safely handles image-loading failures and cross-origin restrictions, and excludes all
 * sensitive user/booking data and fake scannable codes.
 */
export async function renderTicketSouvenirToCanvas(
  data: ShareableTicketData,
  options?: { imageUrl?: string }
): Promise<string | null> {
  if (typeof document === 'undefined') {
    return null;
  }

  try {
    const canvas = document.createElement('canvas');
    canvas.width = 1200;
    canvas.height = 630;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return null;
    }

    const media = getEventMedia(data.category);
    const photoUrl = options?.imageUrl ?? media.imageUrl;

    // 1. Warm cream editorial canvas background
    ctx.fillStyle = '#F7F3EC';
    ctx.fillRect(0, 0, 1200, 630);

    // 2. Main elevated card frame
    ctx.save();
    drawRoundedRect(ctx, 36, 36, 1128, 558, 28);
    ctx.fillStyle = '#FFFCF7';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = 'rgba(18, 19, 22, 0.12)';
    ctx.stroke();
    ctx.clip();

    // 3. Left photographic panel (460px wide) with safe CORS image load + rich fallback gradient
    const photoWidth = 460;
    const fallbackGrad = ctx.createLinearGradient(36, 36, 36 + photoWidth, 594);
    fallbackGrad.addColorStop(0, '#0D5C63');
    fallbackGrad.addColorStop(0.55, '#121316');
    fallbackGrad.addColorStop(1, '#09494F');
    ctx.fillStyle = fallbackGrad;
    ctx.fillRect(36, 36, photoWidth, 558);

    const loadedImg = await loadCorsImage(photoUrl);
    if (loadedImg) {
      try {
        // Object-fit: cover math
        const boxRatio = photoWidth / 558;
        const imgRatio = loadedImg.width / Math.max(loadedImg.height, 1);
        let drawW = photoWidth;
        let drawH = 558;
        let offsetX = 36;
        let offsetY = 36;

        if (imgRatio > boxRatio) {
          drawH = 558;
          drawW = drawH * imgRatio;
          offsetX = 36 - (drawW - photoWidth) / 2;
        } else {
          drawW = photoWidth;
          drawH = drawW / imgRatio;
          offsetY = 36 - (drawH - 558) / 2;
        }

        ctx.save();
        ctx.beginPath();
        ctx.rect(36, 36, photoWidth, 558);
        ctx.clip();
        ctx.drawImage(loadedImg, offsetX, offsetY, drawW, drawH);
        ctx.restore();
      } catch {
        // Fallback gradient already rendered cleanly beneath
      }
    }

    // Subtle dark gradient veil over photo for crisp category badge contrast
    const photoOverlay = ctx.createLinearGradient(36, 36, 36, 594);
    photoOverlay.addColorStop(0, 'rgba(18, 19, 22, 0.35)');
    photoOverlay.addColorStop(0.6, 'rgba(18, 19, 22, 0.12)');
    photoOverlay.addColorStop(1, 'rgba(18, 19, 22, 0.65)');
    ctx.fillStyle = photoOverlay;
    ctx.fillRect(36, 36, photoWidth, 558);

    // Category pill on top-left of photo
    ctx.font = '600 18px "DM Sans", system-ui, sans-serif';
    const catWidth = Math.min(ctx.measureText(data.category).width + 36, 360);
    drawRoundedRect(ctx, 68, 68, catWidth, 40, 20);
    ctx.fillStyle = '#FFFCF7';
    ctx.fill();
    ctx.fillStyle = '#121316';
    ctx.textBaseline = 'middle';
    ctx.fillText(data.category, 86, 88);

    // Bottom caption on photo
    ctx.font = '600 16px "DM Sans", system-ui, sans-serif';
    ctx.fillStyle = '#FFFCF7';
    ctx.fillText('Live Event Souvenir', 68, 546);

    // 4. Right editorial ticket details panel
    const panelX = 536;
    const panelMaxW = 580;

    // Minimal brand emblem + EventHub wordmark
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

    // Event Title (Anton condensed uppercase, wrapped nicely up to 2 lines)
    ctx.font = '400 46px "Anton", "DM Sans", system-ui, sans-serif';
    ctx.fillStyle = '#121316';
    ctx.textBaseline = 'top';
    const titleLines = wrapCanvasText(ctx, data.eventName.toUpperCase(), panelMaxW, 2);
    titleLines.forEach((line, idx) => {
      ctx.fillText(line, panelX, 142 + idx * 52);
    });

    // Subtle divider
    const metaStartY = titleLines.length > 1 ? 268 : 226;
    ctx.strokeStyle = 'rgba(18, 19, 22, 0.1)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(panelX, metaStartY);
    ctx.lineTo(panelX + panelMaxW, metaStartY);
    ctx.stroke();

    // Structured details grid (Venue, Date & Time, Ticket Quantity)
    const formattedDate = formatEventDate(data.eventDateTime);
    const seatLabel = `${data.ticketCount} ${data.ticketCount === 1 ? 'Ticket' : 'Tickets'} Reserved`;

    const drawMetaRow = (label: string, value: string, y: number) => {
      ctx.font = '500 16px "DM Sans", system-ui, sans-serif';
      ctx.fillStyle = '#555861';
      ctx.fillText(label, panelX, y);

      ctx.font = '600 22px "DM Sans", system-ui, sans-serif';
      ctx.fillStyle = '#121316';
      const valLines = wrapCanvasText(ctx, value, panelMaxW, 1);
      ctx.fillText(valLines[0] ?? value, panelX, y + 24);
    };

    drawMetaRow('Venue', data.venue, metaStartY + 24);
    drawMetaRow('Date & Time', formattedDate, metaStartY + 96);

    // Ticket quantity pill badge
    const badgeY = metaStartY + 174;
    drawRoundedRect(ctx, panelX, badgeY, 240, 44, 8);
    ctx.fillStyle = '#0D5C63';
    ctx.fill();
    ctx.font = '600 18px "DM Sans", system-ui, sans-serif';
    ctx.fillStyle = '#FFFCF7';
    ctx.textBaseline = 'middle';
    ctx.fillText(seatLabel, panelX + 20, badgeY + 22);

    // Clear souvenir disclaimer footer (no fake QR/barcodes, no private info)
    ctx.font = '500 15px "DM Sans", system-ui, sans-serif';
    ctx.fillStyle = '#555861';
    ctx.textBaseline = 'bottom';
    ctx.fillText(
      'Booking souvenir & summary — not a transferable admission ticket.',
      panelX,
      562
    );

    ctx.restore();

    try {
      return canvas.toDataURL('image/png');
    } catch {
      // If canvas was tainted by a cross-origin image despite CORS header, return null gracefully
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

async function dataUrlToPngFile(dataUrl: string, eventName: string): Promise<File | null> {
  if (typeof File === 'undefined' || typeof fetch !== 'function') {
    return null;
  }
  try {
    const response = await fetch(dataUrl);
    const blob = await response.blob();
    return new File([blob], `${slugifyFileName(eventName)}-souvenir.png`, {
      type: 'image/png',
    });
  } catch {
    return null;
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
    // Fall through to execCommand fallback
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
