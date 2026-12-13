import { FormEvent, useCallback, useEffect, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { HelpCircle, MessageCircle, Ticket } from 'lucide-react';
import { Button } from '../components/Button';
import { DisplayHeading } from '../components/DisplayHeading';
import { getErrorMessage } from '../services/api';
import {
  askChatbotApi,
  createSupportTicketApi,
  listHelpFaqsApi,
  listSupportTicketsApi,
} from '../services/supportApi';
import type { ChatbotResponse, HelpFaq, SupportTicket } from '../types/support';

export function SupportPage() {
  const prefersReducedMotion = useReducedMotion();
  const faqRequestId = useRef(0);

  const [faqs, setFaqs] = useState<HelpFaq[]>([]);
  const [faqQuery, setFaqQuery] = useState('');
  const [faqError, setFaqError] = useState('');
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [ticketsError, setTicketsError] = useState('');

  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [ticketMessage, setTicketMessage] = useState('');
  const [ticketError, setTicketError] = useState('');
  const [isSubmittingTicket, setIsSubmittingTicket] = useState(false);

  const [chatInput, setChatInput] = useState('');
  const [chatHistory, setChatHistory] = useState<
    Array<{ role: 'user' | 'bot'; text: string; notice?: string }>
  >([]);
  const [chatError, setChatError] = useState('');
  const [isChatting, setIsChatting] = useState(false);

  const loadFaqs = useCallback(async (query: string) => {
    const requestId = ++faqRequestId.current;
    setFaqError('');
    try {
      const result = await listHelpFaqsApi(query);
      if (requestId !== faqRequestId.current) return;
      setFaqs(result.faqs);
    } catch (error) {
      if (requestId !== faqRequestId.current) return;
      setFaqError(getErrorMessage(error, 'Failed to load FAQs.'));
    }
  }, []);

  const loadTickets = useCallback(async () => {
    setTicketsError('');
    try {
      const result = await listSupportTicketsApi();
      setTickets(result.tickets);
    } catch (error) {
      setTicketsError(getErrorMessage(error, 'Failed to load support tickets.'));
    }
  }, []);

  useEffect(() => {
    void loadFaqs('');
    void loadTickets();
  }, [loadFaqs, loadTickets]);

  useEffect(() => {
    const handle = window.setTimeout(() => {
      void loadFaqs(faqQuery);
    }, 250);
    return () => window.clearTimeout(handle);
  }, [faqQuery, loadFaqs]);

  async function handleCreateTicket(event: FormEvent) {
    event.preventDefault();
    setTicketError('');
    setTicketMessage('');
    if (!subject.trim() || !message.trim()) {
      setTicketError('Subject and message are required.');
      return;
    }
    setIsSubmittingTicket(true);
    try {
      const result = await createSupportTicketApi({
        subject: subject.trim(),
        message: message.trim(),
      });
      setTickets((prev) => [result.ticket, ...prev]);
      setSubject('');
      setMessage('');
      setTicketMessage('Support ticket submitted.');
    } catch (error) {
      setTicketError(getErrorMessage(error, 'Failed to submit support ticket.'));
    } finally {
      setIsSubmittingTicket(false);
    }
  }

  async function handleChatSubmit(event: FormEvent) {
    event.preventDefault();
    const trimmed = chatInput.trim();
    if (!trimmed) return;
    setChatError('');
    setIsChatting(true);
    setChatHistory((prev) => [...prev, { role: 'user', text: trimmed }]);
    setChatInput('');
    try {
      const result: ChatbotResponse = await askChatbotApi(trimmed);
      setChatHistory((prev) => [
        ...prev,
        { role: 'bot', text: result.reply, notice: result.notice },
      ]);
    } catch (error) {
      setChatError(getErrorMessage(error, 'Failed to reach the demo chatbot.'));
    } finally {
      setIsChatting(false);
    }
  }

  return (
    <main data-testid="support-page" className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <motion.section
        initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25, ease: 'easeOut' }}
        className="relative overflow-hidden rounded-[5px] border border-[#121316]/12 bg-[linear-gradient(135deg,#F7F3EC_0%,#E8F0F0_55%,#F7F3EC_100%)] px-6 py-10 sm:px-10"
      >
        <div
          className="pointer-events-none absolute inset-0 opacity-40"
          style={{
            backgroundImage:
              'radial-gradient(circle at 12% 20%, rgba(13,92,99,0.18), transparent 40%), radial-gradient(circle at 88% 10%, rgba(196,73,0,0.12), transparent 35%)',
          }}
          aria-hidden="true"
        />
        <div className="relative">
          <p className="text-sm font-semibold uppercase tracking-[0.14em] text-[#0D5C63]">
            EventHub customer care
          </p>
          <DisplayHeading as="h1" size="page" highlight="Support" className="mt-2">
            Help &amp;
          </DisplayHeading>
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-[#555861]">
            Search FAQs, open a ticket, or ask the local rule-based assistant. No paid AI and no
            OTP flows — everything stays inside EventHub simulation mode.
          </p>
        </div>
      </motion.section>

      <div className="mt-10 grid gap-8 lg:grid-cols-[1.4fr_1fr]">
        <section aria-labelledby="faqs-heading">
          <div className="mb-4 flex items-center gap-2">
            <HelpCircle className="h-5 w-5 text-[#0D5C63]" aria-hidden="true" />
            <h2 id="faqs-heading" className="text-xl font-bold text-[#121316]">
              Searchable FAQs
            </h2>
          </div>
          <label className="block text-sm font-semibold text-[#121316]" htmlFor="faq-search">
            Search FAQs
          </label>
          <input
            id="faq-search"
            value={faqQuery}
            onChange={(event) => setFaqQuery(event.target.value)}
            className="mt-2 w-full rounded-[5px] border-[1.5px] border-[#121316]/20 bg-[#FFFCF7] px-3 py-2.5 text-sm outline-none focus:border-[#0D5C63]"
            placeholder="Try refund, booking, ticket…"
          />
          {faqError && (
            <p className="mt-2 text-sm text-[#C44900]" role="alert">
              {faqError}
            </p>
          )}
          <ul className="mt-4 space-y-3">
            {faqs.map((faq) => (
              <li key={faq.id}>
                <details className="rounded-[5px] border border-[#121316]/12 bg-[#FFFCF7] px-4 py-3">
                  <summary className="cursor-pointer font-semibold text-[#121316]">
                    <span className="mr-2 text-xs font-semibold uppercase tracking-wide text-[#0D5C63]">
                      {faq.category}
                    </span>
                    {faq.question}
                  </summary>
                  <p className="mt-2 text-sm leading-relaxed text-[#555861]">{faq.answer}</p>
                </details>
              </li>
            ))}
          </ul>
        </section>

        <div className="space-y-8">
          <section aria-labelledby="ticket-heading">
            <div className="mb-4 flex items-center gap-2">
              <Ticket className="h-5 w-5 text-[#0D5C63]" aria-hidden="true" />
              <h2 id="ticket-heading" className="text-xl font-bold text-[#121316]">
                Your tickets
              </h2>
            </div>
            <form
              onSubmit={(event) => void handleCreateTicket(event)}
              className="space-y-3 rounded-[5px] border border-[#121316]/12 bg-[#FFFCF7] p-4"
            >
              <div>
                <label htmlFor="ticket-subject" className="text-sm font-semibold">
                  Subject
                </label>
                <input
                  id="ticket-subject"
                  value={subject}
                  onChange={(event) => setSubject(event.target.value)}
                  className="mt-1.5 w-full rounded-[5px] border-[1.5px] border-[#121316]/20 bg-[#F7F3EC] px-3 py-2.5 text-sm outline-none focus:border-[#0D5C63]"
                />
              </div>
              <div>
                <label htmlFor="ticket-message" className="text-sm font-semibold">
                  Message
                </label>
                <textarea
                  id="ticket-message"
                  value={message}
                  onChange={(event) => setMessage(event.target.value)}
                  rows={4}
                  className="mt-1.5 w-full rounded-[5px] border-[1.5px] border-[#121316]/20 bg-[#F7F3EC] px-3 py-2.5 text-sm outline-none focus:border-[#0D5C63]"
                />
              </div>
              {ticketError && (
                <p className="text-sm text-[#C44900]" role="alert">
                  {ticketError}
                </p>
              )}
              {ticketMessage && (
                <p className="text-sm text-[#0D5C63]" role="status">
                  {ticketMessage}
                </p>
              )}
              <Button type="submit" disabled={isSubmittingTicket} className="w-full">
                {isSubmittingTicket ? 'Submitting…' : 'Submit ticket'}
              </Button>
            </form>

            {ticketsError && (
              <p className="mt-3 text-sm text-[#C44900]" role="alert">
                {ticketsError}
              </p>
            )}
            <ul className="mt-4 space-y-2">
              {tickets.map((ticket) => (
                <li
                  key={ticket.id}
                  className="rounded-[5px] border border-[#121316]/10 bg-[#FFFCF7] px-3 py-2.5 text-sm"
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-semibold">{ticket.subject}</p>
                    <span className="rounded-[4px] bg-[#0D5C63]/10 px-2 py-0.5 text-xs font-semibold uppercase text-[#0D5C63]">
                      {ticket.status.replace('_', ' ')}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          </section>

          <section
            data-testid="support-chatbot"
            aria-labelledby="chatbot-heading"
            className="rounded-[5px] border border-[#121316]/12 bg-[#121316] p-4 text-[#F7F3EC]"
          >
            <div className="mb-3 flex items-center gap-2">
              <MessageCircle className="h-5 w-5 text-[#7CC4C8]" aria-hidden="true" />
              <h2 id="chatbot-heading" className="text-lg font-bold">
                Quick assistant
              </h2>
            </div>
            <p className="text-xs leading-relaxed text-[#F7F3EC]/65">
              Local keyword rules only — no paid AI provider.
            </p>
            <div className="mt-3 max-h-48 space-y-2 overflow-y-auto rounded-[5px] bg-[#FFFCF7]/06 p-3">
              {chatHistory.length === 0 && (
                <p className="text-sm text-[#F7F3EC]/55">Ask about booking, refunds, or tickets.</p>
              )}
              {chatHistory.map((entry, index) => (
                <div
                  key={`${entry.role}-${index}`}
                  className={`rounded-[5px] px-3 py-2 text-sm ${
                    entry.role === 'user'
                      ? 'ml-6 bg-[#0D5C63] text-[#FFFCF7]'
                      : 'mr-6 bg-[#FFFCF7]/10 text-[#F7F3EC]'
                  }`}
                >
                  <p>{entry.text}</p>
                  {entry.notice && (
                    <p className="mt-1 text-[11px] uppercase tracking-wide text-[#7CC4C8]">
                      {entry.notice}
                    </p>
                  )}
                </div>
              ))}
            </div>
            <form
              onSubmit={(event) => void handleChatSubmit(event)}
              className="mt-3 flex flex-col gap-2"
            >
              <label htmlFor="chatbot-input" className="text-sm font-semibold">
                Ask a question
              </label>
              <input
                id="chatbot-input"
                value={chatInput}
                onChange={(event) => setChatInput(event.target.value)}
                aria-label="Ask the demo chatbot"
                className="rounded-[5px] border border-[#FFFCF7]/20 bg-[#FFFCF7]/08 px-3 py-2.5 text-sm text-[#FFFCF7] outline-none placeholder:text-[#F7F3EC]/45 focus:border-[#7CC4C8]"
                placeholder="How do refunds work?"
              />
              {chatError && (
                <p className="text-sm text-[#FFB4A2]" role="alert">
                  {chatError}
                </p>
              )}
              <Button type="submit" variant="on-dark" disabled={isChatting} className="self-end">
                {isChatting ? 'Sending…' : 'Send'}
              </Button>
            </form>
          </section>
        </div>
      </div>
    </main>
  );
}
