import { apiRequest, getStoredToken, resolveApiUrl } from './api';

export interface UserTicket {
  ticketRef: string;
  qrPayload: string;
  status: 'valid' | 'checked_in' | 'cancelled' | 'refunded';
  bookingId: number;
  seatLabel: string | null;
}

export function listMyTicketsApi(): Promise<{ tickets: UserTicket[] }> {
  return apiRequest<{ tickets: UserTicket[] }>('/api/tickets/me');
}

export async function downloadTicketDocument(ticketRef: string, kind: 'pdf' | 'invoice'): Promise<void> {
  const token = getStoredToken();
  const headers: Record<string, string> = {};
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  const response = await fetch(resolveApiUrl(`/api/tickets/${ticketRef}/${kind}`), { headers });
  if (!response.ok) {
    throw new Error('Failed to download ticket document');
  }
  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = kind === 'pdf' ? `eventhub-ticket-${ticketRef}.pdf` : `eventhub-invoice-${ticketRef}.pdf`;
  link.click();
  URL.revokeObjectURL(url);
}
