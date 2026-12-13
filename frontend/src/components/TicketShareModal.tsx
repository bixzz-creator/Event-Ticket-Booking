import {
  Calendar,
  Check,
  Copy,
  Download,
  MapPin,
  MessageCircle,
  Share2,
  Ticket,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { formatInr } from '../utils/currency';
import { formatEventDate } from '../utils/dateFormat';
import { resolveEventImage } from '../utils/eventMedia';
import {
  buildWhatsAppShareUrl,
  copyTicketDetails,
  createTicketSaveLock,
  describeSaveTicketOutcome,
  renderTicketSouvenirToCanvas,
  saveTicketImage,
  shareTicketSouvenir,
  type ShareableTicketData,
} from '../utils/ticketShare';
import { BrandLogo } from './BrandLogo';
import { Button } from './Button';
import { DisplayHeading } from './DisplayHeading';
import { EventImage } from './EventImage';
import { ModalDialog } from './ModalDialog';

interface TicketShareModalProps {
  ticketData: ShareableTicketData;
  onClose: () => void;
}

export function TicketShareModal({ ticketData, onClose }: TicketShareModalProps) {
  const isLockedRef = useRef(false);
  const saveLockRef = useRef(createTicketSaveLock());
  const [pngDataUrl, setPngDataUrl] = useState<string | null>(null);
  const [isGenerating, setIsGenerating] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: 'info' | 'success' | 'error';
    text: string;
  } | null>(null);
  const [copied, setCopied] = useState(false);

  const media = resolveEventImage(ticketData.category, ticketData.coverImageUrl);
  const whatsappUrl = buildWhatsAppShareUrl(ticketData);
  const seatLabel = `${ticketData.ticketCount} ${ticketData.ticketCount === 1 ? 'ticket' : 'tickets'} reserved`;

  useEffect(() => {
    let active = true;
    setIsGenerating(true);

    renderTicketSouvenirToCanvas(ticketData, { imageUrl: media.src })
      .then((url) => {
        if (active) {
          setPngDataUrl(url);
          if (!url) {
            setFeedback({
              type: 'error',
              text: 'Could not generate the ticket image. You can still copy details or share via WhatsApp.',
            });
          }
        }
      })
      .finally(() => {
        if (active) {
          setIsGenerating(false);
        }
      });

    return () => {
      active = false;
    };
  }, [ticketData, media.src]);

  async function handleWebShare() {
    setFeedback(null);
    const outcome = await shareTicketSouvenir(ticketData, pngDataUrl);
    if (outcome === 'shared') {
      setFeedback({ type: 'success', text: 'Shared your event souvenir.' });
    } else if (outcome === 'cancelled') {
      setFeedback({ type: 'info', text: 'Sharing was cancelled.' });
    } else if (outcome === 'unsupported') {
      setFeedback({
        type: 'info',
        text: 'Direct sharing is not supported in this browser. Save the PNG, copy details, or share via WhatsApp below.',
      });
    } else {
      setFeedback({
        type: 'error',
        text: 'Could not open the share sheet. Try downloading the PNG or copying the details instead.',
      });
    }
  }

  async function handleSavePng() {
    setFeedback(null);
    setIsSaving(true);

    const outcome = await saveLockRef.current.run(async () => {
      let url = pngDataUrl;
      if (!url) {
        url = await renderTicketSouvenirToCanvas(ticketData, { imageUrl: media.src });
        if (url) {
          setPngDataUrl(url);
        }
      }
      return saveTicketImage(url, ticketData);
    });

    setFeedback(describeSaveTicketOutcome(outcome));
    setIsSaving(false);
  }

  async function handleCopy() {
    setFeedback(null);
    const ok = await copyTicketDetails(ticketData);
    if (ok) {
      setCopied(true);
      setFeedback({ type: 'success', text: 'Event summary copied to clipboard.' });
      window.setTimeout(() => setCopied(false), 2500);
    } else {
      setFeedback({
        type: 'error',
        text: 'Could not copy automatically. Please copy the details manually.',
      });
    }
  }

  return (
    <ModalDialog
      labelledBy="share-ticket-modal-title"
      isLockedRef={isLockedRef}
      onClose={onClose}
      maxWidthClass="max-w-xl"
      panelClassName="p-4 sm:p-6"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <DisplayHeading
            as="h2"
            id="share-ticket-modal-title"
            size="modal"
            highlight="Souvenir"
          >
            Share Ticket
          </DisplayHeading>
          <p className="mt-1.5 text-sm text-[#555861]">
            Preview, save, or share your event souvenir. Emails, passwords, and login tokens are never
            included.
          </p>
        </div>

        <Button
          variant="secondary"
          size="icon"
          aria-label="Close share preview"
          onClick={onClose}
          className="h-11 w-11 shrink-0"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </Button>
      </div>

      {/* Live Visual Souvenir Preview Card — stacks cleanly on mobile */}
      <div
        data-testid="ticket-share-preview"
        className="mt-5 overflow-hidden rounded-lg border-[1.5px] border-[#121316] bg-[#FFFCF7] shadow-[4px_4px_0_#121316]"
      >
        <div className="grid grid-cols-1 sm:grid-cols-[0.95fr_1.35fr]">
          <div className="relative h-40 border-b-[1.5px] border-[#121316] bg-[#121316] sm:h-auto sm:min-h-[220px] sm:border-b-0 sm:border-r-[1.5px]">
            <EventImage
              src={media.src}
              alt={ticketData.eventName}
              fallbackGradient={media.fallbackGradient}
              eager
              className="h-full w-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#121316]/75 via-[#121316]/15 to-transparent" />
            <span className="absolute left-3 top-3 rounded-[5px] bg-[#FFFCF7] px-2.5 py-1 text-xs font-semibold text-[#121316]">
              {ticketData.category}
            </span>
            <span className="absolute bottom-3 left-3 text-xs font-semibold text-[#FFFCF7]">
              Live Event Souvenir
            </span>
          </div>

          <div className="flex flex-col justify-between p-4 sm:p-5">
            <div>
              <BrandLogo size="sm" />
              <DisplayHeading as="h3" size="card" className="mt-3 text-xl break-words">
                {ticketData.eventName}
              </DisplayHeading>

              <dl className="mt-3 space-y-2 text-sm text-[#121316]/80">
                <div className="flex items-start gap-2">
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#0D5C63]" aria-hidden="true" />
                  <dd className="break-words">{ticketData.venue}</dd>
                </div>
                <div className="flex items-start gap-2">
                  <Calendar className="mt-0.5 h-4 w-4 shrink-0 text-[#0D5C63]" aria-hidden="true" />
                  <dd>{formatEventDate(ticketData.eventDateTime)}</dd>
                </div>
                {ticketData.bookingReference && (
                  <div className="flex items-start gap-2">
                    <Ticket className="mt-0.5 h-4 w-4 shrink-0 text-[#0D5C63]" aria-hidden="true" />
                    <dd>
                      Ref {ticketData.bookingReference}
                      {ticketData.status ? ` · ${ticketData.status}` : ''}
                    </dd>
                  </div>
                )}
                {typeof ticketData.totalPrice === 'number' && (
                  <div className="flex items-start gap-2">
                    <dd className="font-semibold text-[#121316]">
                      Total {formatInr(ticketData.totalPrice)}
                    </dd>
                  </div>
                )}
                <div className="flex items-start gap-2">
                  <Ticket className="mt-0.5 h-4 w-4 shrink-0 text-[#0D5C63]" aria-hidden="true" />
                  <dd className="font-semibold text-[#0D5C63]">{seatLabel}</dd>
                </div>
              </dl>
            </div>

            <p className="mt-4 border-t border-[#121316]/12 pt-3 text-xs text-[#555861]">
              Booking souvenir &amp; summary — not a transferable admission ticket.
            </p>
          </div>
        </div>
      </div>

      {feedback && (
        <div
          role={feedback.type === 'error' ? 'alert' : 'status'}
          className={`mt-4 rounded-[5px] border-[1.5px] px-3.5 py-2.5 text-sm font-medium ${
            feedback.type === 'error'
              ? 'border-[#B91C1C] bg-[#FEF2F2] text-[#991B1B]'
              : feedback.type === 'success'
                ? 'border-[#0D5C63] bg-[#0D5C63]/10 text-[#0D5C63]'
                : 'border-[#121316]/25 bg-[#F7F3EC] text-[#121316]'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Unified Touch-Friendly Action Grid */}
      <div className="mt-5 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        <Button variant="primary" onClick={handleWebShare} className="w-full">
          <Share2 className="h-4 w-4" aria-hidden="true" />
          Share Ticket
        </Button>

        <Button
          variant="primary"
          onClick={handleSavePng}
          disabled={isGenerating || isSaving}
          className="w-full"
        >
          <Download className="h-4 w-4" aria-hidden="true" />
          {isSaving ? 'Saving…' : 'Save Ticket PNG'}
        </Button>

        <Button variant="secondary" onClick={handleCopy} className="w-full">
          {copied ? (
            <>
              <Check className="h-4 w-4 text-[#0D5C63]" aria-hidden="true" />
              Copied
            </>
          ) : (
            <>
              <Copy className="h-4 w-4" aria-hidden="true" />
              Copy Details
            </>
          )}
        </Button>

        <a
          href={whatsappUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="btn-eh btn-eh-paper h-11 w-full px-4 text-sm"
        >
          <MessageCircle className="h-4 w-4 text-[#0D5C63]" aria-hidden="true" />
          Share on WhatsApp
        </a>
      </div>
    </ModalDialog>
  );
}
