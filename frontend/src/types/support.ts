export interface HelpFaq {
  id: number;
  category: string;
  question: string;
  answer: string;
  keywords: string;
  sortOrder: number;
}

export interface SupportTicketMessage {
  id: number;
  ticketId: number;
  senderUserId: number;
  senderRole: 'user' | 'admin';
  body: string;
  createdAt: string;
}

export interface SupportTicket {
  id: number;
  userId: number;
  subject: string;
  status: 'open' | 'in_progress' | 'resolved' | 'closed';
  createdAt: string;
  updatedAt: string;
  messages: SupportTicketMessage[];
}

export interface ChatbotResponse {
  reply: string;
  matchedRule: string;
  notice: string;
}
