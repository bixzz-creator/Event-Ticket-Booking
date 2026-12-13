import crypto from 'crypto';

export const DEMO_TICKETS_NOTICE =
  'EventHub demo digital tickets — for demonstration only; QR codes are simulated.';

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

export function buildDemoTicketPdf(ticketRef: string): string {
  return [
    '%PDF-1.1 DEMO',
    'EventHub DEMO Ticket',
    `Ticket reference: ${ticketRef}`,
    'This is a DEMO digital ticket — not valid for real admission.',
  ].join('\n');
}

export function buildDemoInvoice(ticketRef: string): string {
  return [
    'EventHub DEMO Invoice',
    `Ticket reference: ${ticketRef}`,
    'This demo invoice is for demonstration only — no real payment was collected.',
  ].join('\n');
}
