import { apiRequest } from './api';
import type { ChatbotResponse, HelpFaq, SupportTicket } from '../types/support';

export function listHelpFaqsApi(query?: string): Promise<{ faqs: HelpFaq[] }> {
  const q = query?.trim();
  const path = q
    ? `/api/support/faqs?q=${encodeURIComponent(q)}`
    : '/api/support/faqs';
  return apiRequest<{ faqs: HelpFaq[] }>(path, { auth: false });
}

export function askChatbotApi(message: string): Promise<ChatbotResponse> {
  return apiRequest<ChatbotResponse>('/api/support/chatbot', {
    method: 'POST',
    body: { message },
    auth: false,
  });
}

export function listSupportTicketsApi(): Promise<{ tickets: SupportTicket[] }> {
  return apiRequest<{ tickets: SupportTicket[] }>('/api/support/tickets');
}

export function createSupportTicketApi(input: {
  subject: string;
  message: string;
}): Promise<{ ticket: SupportTicket }> {
  return apiRequest<{ ticket: SupportTicket }>('/api/support/tickets', {
    method: 'POST',
    body: input,
  });
}
