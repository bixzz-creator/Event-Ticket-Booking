import crypto from 'crypto';
import { createRequire } from 'module';

const nodeRequire = createRequire(__filename);
const qrCreate = nodeRequire('qrcode/lib/core/qrcode') as {
  create(
    data: string,
    options?: { errorCorrectionLevel?: string }
  ): { modules: { size: number; get(row: number, col: number): number } };
};

export const DEMO_TICKETS_NOTICE =
  'EventHub demo digital tickets — signed QR codes are for demonstration check-in only.';

export const DEMO_TICKET_VERIFY_NOTICE =
  'EventHub demo ticket verification — no live venue hardware involved.';

export const DEMO_REFUND_NOTICE =
  'EventHub simulated refund — no real money is returned; inventory is restored for demo purposes.';

export const DEMO_PAYMENTS_NOTICE =
  'EventHub demo payment history — only checkout demo payments appear here.';

export type TicketStatus = 'valid' | 'checked_in' | 'cancelled' | 'refunded';

function getTicketSigningSecret(): string {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    throw new Error('JWT_SECRET environment variable is not configured');
  }
  return secret;
}

export function createTicketRef(): string {
  const suffix = crypto.randomBytes(8).toString('hex').toUpperCase();
  return `EHTKT-${suffix}`;
}

export function buildQrPayload(ticketRef: string): string {
  const signature = crypto
    .createHmac('sha256', getTicketSigningSecret())
    .update(ticketRef)
    .digest('hex');
  return `${ticketRef}:${signature}`;
}

export function parseAndVerifyQrPayload(qrPayload: string): string | null {
  const separator = qrPayload.lastIndexOf(':');
  if (separator <= 0) {
    return null;
  }

  const ticketRef = qrPayload.slice(0, separator);
  const provided = qrPayload.slice(separator + 1);
  if (!ticketRef.startsWith('EHTKT-') || !/^[a-f0-9]+$/i.test(provided)) {
    return null;
  }

  const expected = crypto
    .createHmac('sha256', getTicketSigningSecret())
    .update(ticketRef)
    .digest('hex');

  const providedBuf = Buffer.from(provided, 'utf8');
  const expectedBuf = Buffer.from(expected, 'utf8');
  if (providedBuf.length !== expectedBuf.length) {
    return null;
  }
  if (!crypto.timingSafeEqual(providedBuf, expectedBuf)) {
    return null;
  }

  return ticketRef;
}

export interface TicketDocument {
  ticketRef: string;
  qrPayload: string;
  status: string;
  seatLabel: string | null;
  unitPrice: number;
  bookingId: number;
  ticketCount: number;
  totalPrice: number;
  eventName: string;
  venue: string;
  eventDateTime: string;
  eventCode: string;
  paymentMethod: string | null;
  paymentAmount: number | null;
  transactionRef: string | null;
}

const SIMULATED_PAYMENT_LABEL =
  'SIMULATED DEMO PAYMENT - no real money was collected.';

function pdfEscape(value: string): string {
  const ascii = value.replace(/[^\x20-\x7E]/g, '?');
  return ascii.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
}

function qrImage(payload: string): { width: number; height: number; hex: string } {
  const symbol = qrCreate.create(payload, { errorCorrectionLevel: 'M' });
  const size = symbol.modules.size;
  const quiet = 4;
  const scale = 4;
  const dimension = (size + quiet * 2) * scale;
  const pixels = Buffer.alloc(dimension * dimension, 255);
  for (let row = 0; row < size; row += 1) {
    for (let col = 0; col < size; col += 1) {
      if (!symbol.modules.get(row, col)) {
        continue;
      }
      const originY = (row + quiet) * scale;
      const originX = (col + quiet) * scale;
      for (let y = 0; y < scale; y += 1) {
        const rowOffset = (originY + y) * dimension;
        for (let x = 0; x < scale; x += 1) {
          pixels[rowOffset + originX + x] = 0;
        }
      }
    }
  }
  return { width: dimension, height: dimension, hex: pixels.toString('hex') };
}

function buildPdf(input: {
  title: string;
  banner: string;
  lines: string[];
  qr?: { width: number; height: number; hex: string };
}): Buffer {
  const commands = [
    '0.051 0.361 0.388 rg',
    '0 770 595 72 re f',
    '1 0.988 0.969 rg',
    'BT',
    '/F1 20 Tf',
    '48 796 Td',
    '(EventHub) Tj',
    '0 -24 Td',
    '/F1 10 Tf',
    `(${pdfEscape(input.banner)}) Tj`,
    'ET',
    '0.071 0.075 0.086 rg',
    'BT',
    '/F1 12 Tf',
  ];
  let firstLine = true;
  for (const line of input.lines) {
    if (firstLine) {
      commands.push('48 740 Td');
      firstLine = false;
    } else {
      commands.push('0 -18 Td');
    }
    commands.push(`(${pdfEscape(line)}) Tj`);
  }
  commands.push('ET');
  if (input.qr) {
    commands.push(
      'q',
      `${input.qr.width} 0 0 ${input.qr.height} 390 560 cm`,
      '/Im1 Do',
      'Q'
    );
  }

  const content = `${commands.join('\n')}\n`;
  const objects: string[] = [];
  objects.push('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');
  objects.push('2 0 obj\n<< /Type /Pages /Count 1 /Kids [3 0 R] >>\nendobj\n');
  const resources = input.qr
    ? '/Resources << /Font << /F1 4 0 R >> /XObject << /Im1 5 0 R >> >>'
    : '/Resources << /Font << /F1 4 0 R >> >>';
  const contentsId = input.qr ? 6 : 5;
  objects.push(
    `3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] ${resources} /Contents ${contentsId} 0 R >>\nendobj\n`
  );
  objects.push('4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n');
  if (input.qr) {
    const imageStream = `${input.qr.hex}>\n`;
    objects.push(
      `5 0 obj\n<< /Type /XObject /Subtype /Image /Width ${input.qr.width} /Height ${input.qr.height} /ColorSpace /DeviceGray /BitsPerComponent 8 /Filter /ASCIIHexDecode /Length ${imageStream.length} >>\nstream\n${imageStream}endstream\nendobj\n`
    );
  }
  objects.push(
    `${contentsId} 0 obj\n<< /Length ${content.length} >>\nstream\n${content}endstream\nendobj\n`
  );

  let body = '%PDF-1.4\n';
  const offsets = [0];
  for (const object of objects) {
    offsets.push(Buffer.byteLength(body, 'latin1'));
    body += object;
  }
  const xrefStart = Buffer.byteLength(body, 'latin1');
  let xref = `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let index = 1; index < offsets.length; index += 1) {
    xref += `${String(offsets[index]).padStart(10, '0')} 00000 n \n`;
  }
  body += xref;
  body += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R /Title (${pdfEscape(input.title)}) >>\nstartxref\n${xrefStart}\n%%EOF\n`;
  return Buffer.from(body, 'latin1');
}

function paymentLines(document: TicketDocument): string[] {
  if (!document.paymentMethod) {
    return ['SIMULATED DEMO PAYMENT - none recorded for this booking. No real money was collected.'];
  }
  const amount =
    document.paymentAmount == null ? 'n/a' : document.paymentAmount.toFixed(2);
  return [
    SIMULATED_PAYMENT_LABEL,
    `Method: ${document.paymentMethod}`,
    `Demo amount: INR ${amount}`,
    `Demo reference: ${document.transactionRef ?? 'n/a'}`,
  ];
}

export async function buildDemoTicketPdf(document: TicketDocument): Promise<Buffer> {
  return buildPdf({
    title: 'EventHub demo ticket',
    banner: 'DEMO TICKET - not valid for real admission',
    qr: qrImage(document.qrPayload),
    lines: [
      document.eventName,
      document.venue,
      document.eventDateTime,
      `Event code: ${document.eventCode}`,
      `Ticket reference: ${document.ticketRef}`,
      `Status: ${document.status}`,
      `Seat: ${document.seatLabel ?? 'General admission'}`,
      `Unit price: INR ${document.unitPrice.toFixed(2)}`,
      `Booking #${document.bookingId}`,
      `Tickets in booking: ${document.ticketCount}`,
      `Booking total: INR ${document.totalPrice.toFixed(2)}`,
      ...paymentLines(document),
      'Scan the QR code for demo check-in. It contains only the ticket reference and its signature.',
    ],
  });
}

export async function buildDemoInvoice(document: TicketDocument): Promise<Buffer> {
  return buildPdf({
    title: 'EventHub demo invoice',
    banner: 'DEMO INVOICE',
    lines: [
      SIMULATED_PAYMENT_LABEL,
      document.eventName,
      document.venue,
      document.eventDateTime,
      `Event code: ${document.eventCode}`,
      `Ticket reference: ${document.ticketRef}`,
      `Booking #${document.bookingId}`,
      `Tickets in booking: ${document.ticketCount}`,
      `Booking total: INR ${document.totalPrice.toFixed(2)}`,
      ...paymentLines(document),
      'This invoice records a simulated EventHub demo payment. No real money was collected.',
    ],
  });
}
