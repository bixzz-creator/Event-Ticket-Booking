export const CHATBOT_DEMO_NOTICE =
  'EventHub demo chatbot — local keyword rules only; no paid AI provider is used.';

interface ChatbotRule {
  id: string;
  keywords: string[];
  reply: string;
}

const RULES: ChatbotRule[] = [
  {
    id: 'refund',
    keywords: ['refund', 'money back'],
    reply:
      'Request a simulated refund from your booking before the event begins. EventHub records one demo refund and restores seats — no real bank transfer happens.',
  },
  {
    id: 'cancel',
    keywords: ['cancel', 'cancellation'],
    reply:
      'Open My Bookings and cancel before the event starts. Cancellation restores inventory and invalidates demo tickets.',
  },
  {
    id: 'payment',
    keywords: ['payment', 'pay', 'upi', 'card', 'wallet', 'checkout'],
    reply:
      'Checkout uses simulated demo payment methods only. Choose a demo account such as upi-success. No real money or banking credentials are collected.',
  },
  {
    id: 'ticket_download',
    keywords: ['download', 'pdf', 'qr', 'invoice', 'share'],
    reply:
      'After confirmation, open your tickets wallet to download the demo PDF/invoice or share the ticket image. QR payloads are verified by EventHub admins.',
  },
  {
    id: 'support',
    keywords: ['support', 'help', 'contact', 'agent', 'human'],
    reply:
      'Browse Help Center FAQs or open a support ticket from the Support page. An EventHub admin can reply and update ticket status.',
  },
  {
    id: 'booking',
    keywords: ['book', 'booking', 'reserve', 'ticket', 'buy'],
    reply:
      'To book on EventHub, open an event from Live Lineup. General admission uses Book Now; reserved seating events go through seat selection and demo checkout.',
  },
];

export function answerChatbotMessage(message: string): {
  reply: string;
  matchedRule: string;
  notice: string;
} {
  const normalized = message.trim().toLowerCase();
  if (!normalized) {
    throw new Error('EMPTY_MESSAGE');
  }

  for (const rule of RULES) {
    if (rule.keywords.some((keyword) => normalized.includes(keyword))) {
      return {
        reply: rule.reply,
        matchedRule: rule.id,
        notice: CHATBOT_DEMO_NOTICE,
      };
    }
  }

  return {
    reply:
      'I could not match that to a demo rule. Search the Help Center FAQs or open a support ticket for an admin reply.',
    matchedRule: 'fallback',
    notice: CHATBOT_DEMO_NOTICE,
  };
}
