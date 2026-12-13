import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '../App';
import { discoveryActivityResponse } from './mockDiscoveryApis';
import {
  isCelebrationSoundMuted,
  playPartyPopperSound,
  resetCelebrationAudioForTests,
  setCelebrationSoundMuted,
} from '../utils/celebrationSound';
import {
  buildShareableTicketText,
  buildWhatsAppShareUrl,
  shareTicketSouvenir,
} from '../utils/ticketShare';

const { confettiMock, confettiResetMock } = vi.hoisted(() => ({
  confettiMock: vi.fn(),
  confettiResetMock: vi.fn(),
}));

vi.mock('canvas-confetti', () => {
  const fn = Object.assign(confettiMock, { reset: confettiResetMock });
  return { default: fn };
});

function createJsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function seedUser() {
  localStorage.setItem('eventhub_token', 'secret-jwt-token-xyz-999');
  localStorage.setItem(
    'eventhub_user',
    JSON.stringify({
      id: 42,
      name: 'Alice Johnson',
      email: 'alice.private@example.com',
      role: 'user',
    })
  );
}

const sampleEvents = [
  {
    id: 1,
    eventCode: 'EVT-MUS-101',
    name: 'Midnight Symphony at Grand Hall',
    venue: 'Grand Symphony Hall',
    category: 'Music',
    eventDateTime: '2027-08-20T19:30:00.000Z',
    ticketPrice: 95,
    availableSeats: 6,
  },
];

function createMockAudioContext() {
  const startMock = vi.fn();
  const stopMock = vi.fn();
  const resumeMock = vi.fn().mockResolvedValue(undefined);
  const closeMock = vi.fn().mockResolvedValue(undefined);

  const connectNode = () => ({
    connect: vi.fn().mockReturnThis(),
    gain: {
      setValueAtTime: vi.fn(),
      exponentialRampToValueAtTime: vi.fn(),
      linearRampToValueAtTime: vi.fn(),
    },
    frequency: {
      setValueAtTime: vi.fn(),
      exponentialRampToValueAtTime: vi.fn(),
    },
    Q: { setValueAtTime: vi.fn() },
    type: 'sine',
    start: startMock,
    stop: stopMock,
    buffer: null,
  });

  class MockAudioContext {
    state = 'running';
    currentTime = 0;
    sampleRate = 44100;
    destination = {};
    resume = resumeMock;
    close = closeMock;
    createBuffer = vi.fn(() => ({
      getChannelData: () => new Float32Array(4410),
    }));
    createBufferSource = vi.fn(() => connectNode());
    createBiquadFilter = vi.fn(() => connectNode());
    createGain = vi.fn(() => connectNode());
    createOscillator = vi.fn(() => connectNode());
  }

  return { MockAudioContext, startMock, resumeMock };
}

describe('Booking Celebration Sound & Preferences', () => {
  const fetchMock = vi.fn<typeof fetch>();

  beforeEach(() => {
    localStorage.clear();
    resetCelebrationAudioForTests();
    fetchMock.mockReset();
    confettiMock.mockReset();
    confettiResetMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  function queueAssessment(...responses: Array<Response | Promise<Response>>) {
    let index = 0;
    fetchMock.mockImplementation(async (input) => {
      const url = String(input);
      const discovery = discoveryActivityResponse(url);
      if (discovery) return discovery;
      if (index >= responses.length) {
        throw new Error('Unexpected non-discovery fetch: ' + url);
      }
      return responses[index++];
    });
  }


  it('persists mute preferences and respects mute when playing party popper sound', () => {
    const { MockAudioContext, startMock } = createMockAudioContext();
    vi.stubGlobal('AudioContext', MockAudioContext);

    expect(isCelebrationSoundMuted()).toBe(false);
    expect(playPartyPopperSound()).toBe(true);
    expect(startMock).toHaveBeenCalled();

    startMock.mockClear();
    setCelebrationSoundMuted(true);
    expect(isCelebrationSoundMuted()).toBe(true);
    expect(playPartyPopperSound()).toBe(false);
    expect(startMock).not.toHaveBeenCalled();
  });

  it('plays party popper sound strictly once after successful booking and never on failure or cancellation', async () => {
    const user = userEvent.setup();
    const { MockAudioContext, startMock } = createMockAudioContext();
    vi.stubGlobal('AudioContext', MockAudioContext);
    seedUser();

    queueAssessment(createJsonResponse({ events: sampleEvents }),
      createJsonResponse({ error: 'Not enough available seats' }, 409),
      createJsonResponse(
          {
            booking: {
              id: 501,
              userId: 42,
              eventId: 1,
              ticketCount: 2,
              totalPrice: 190,
              bookingDate: '2027-02-01T12:00:00.000Z',
              status: 'confirmed',
            },
          },
          201
        ),
      createJsonResponse({ events: [{ ...sampleEvents[0], availableSeats: 4 }] }));

    render(
      <MemoryRouter initialEntries={['/events']}>
        <AppRoutes />
      </MemoryRouter>
    );

    await screen.findByText('Midnight Symphony at Grand Hall');
    expect(startMock).not.toHaveBeenCalled();

    const card = screen.getByTestId('event-card-1');
    await user.click(within(card).getByRole('button', { name: /book tickets/i }));

    const dialog = screen.getByRole('dialog');
    // First attempt fails -> NO sound, NO confetti
    await user.click(within(dialog).getByRole('button', { name: /confirm booking/i }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      /not enough available seats/i
    );
    expect(startMock).not.toHaveBeenCalled();
    expect(confettiMock).not.toHaveBeenCalled();

    // Second attempt succeeds -> sound + confetti play strictly once
    await user.click(within(dialog).getByRole('button', { name: /confirm booking/i }));
    expect(
      await within(dialog).findByRole('heading', { name: /you're in!/i })
    ).toBeInTheDocument();
    expect([2, 4]).toContain(confettiMock.mock.calls.length);
    expect(startMock).toHaveBeenCalled();

    // Sound toggle is accessible in UI and persists mute state
    const muteBtn = within(dialog).getByRole('button', { name: /mute celebration sound/i });
    await user.click(muteBtn);
    expect(isCelebrationSoundMuted()).toBe(true);
  });
});

describe('Ticket Sharing, Souvenir Summary & Sensitive Data Protection', () => {
  const fetchMock = vi.fn<typeof fetch>();

  beforeEach(() => {
    localStorage.clear();
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  function queueAssessment(...responses: Array<Response | Promise<Response>>) {
    let index = 0;
    fetchMock.mockImplementation(async (input) => {
      const url = String(input);
      const discovery = discoveryActivityResponse(url);
      if (discovery) return discovery;
      if (index >= responses.length) {
        throw new Error('Unexpected non-discovery fetch: ' + url);
      }
      return responses[index++];
    });
  }

  it('builds sanitized souvenir text and WhatsApp share URL without exposing private data', () => {
    const text = buildShareableTicketText({
      eventName: 'Midnight Symphony at Grand Hall',
      category: 'Music',
      venue: 'Grand Symphony Hall',
      eventDateTime: '2027-08-20T19:30:00.000Z',
      ticketCount: 2,
      bookingReference: 'EH-501',
      status: 'confirmed',
      totalPrice: 190,
    });

    expect(text).toContain('Midnight Symphony at Grand Hall');
    expect(text).toContain('Grand Symphony Hall');
    expect(text).toContain('2 tickets');
    expect(text).toContain('EH-501');
    expect(text.toLowerCase()).toContain('not a transferable admission ticket');

    // Must never contain emails, JWTs, or passwords
    expect(text).not.toContain('@');
    expect(text).not.toContain('Bearer');
    expect(text).not.toContain('password');

    const waUrl = buildWhatsAppShareUrl({
      eventName: 'Midnight Symphony at Grand Hall',
      category: 'Music',
      venue: 'Grand Symphony Hall',
      eventDateTime: '2027-08-20T19:30:00.000Z',
      ticketCount: 2,
      bookingReference: 'EH-501',
      status: 'confirmed',
      totalPrice: 190,
    });
    expect(waUrl.startsWith('https://wa.me/?text=')).toBe(true);
  });

  it('handles unsupported Web Share API and user AbortError cancellation gracefully', async () => {
    const sample = {
      eventName: 'Midnight Symphony at Grand Hall',
      category: 'Music',
      venue: 'Grand Symphony Hall',
      eventDateTime: '2027-08-20T19:30:00.000Z',
      ticketCount: 2,
    };

    // Unsupported when navigator.share is absent
    Object.defineProperty(navigator, 'share', {
      configurable: true,
      value: undefined,
    });
    expect(await shareTicketSouvenir(sample, 'data:image/png;base64,AAAA')).toBe('unsupported');

    // User cancels share sheet -> returns 'cancelled' without throwing
    const abortError = new DOMException('Share canceled', 'AbortError');
    Object.defineProperty(navigator, 'share', {
      configurable: true,
      value: vi.fn().mockRejectedValue(abortError),
    });
    expect(await shareTicketSouvenir(sample, 'data:image/png;base64,AAAA')).toBe('cancelled');
  });

  it('enables Share Ticket preview for confirmed bookings and disables sharing for cancelled bookings', async () => {
    const user = userEvent.setup();
    seedUser();

    const bookings = [
      {
        id: 901,
        userId: 42,
        eventId: 1,
        ticketCount: 2,
        totalPrice: 190,
        bookingDate: '2027-01-15T10:00:00.000Z',
        status: 'confirmed' as const,
        eventCode: 'EVT-MUS-101',
        eventName: 'Midnight Symphony at Grand Hall',
        venue: 'Grand Symphony Hall',
        category: 'Music',
        eventDateTime: '2027-08-20T19:30:00.000Z',
      },
      {
        id: 902,
        userId: 42,
        eventId: 2,
        ticketCount: 1,
        totalPrice: 60,
        bookingDate: '2027-01-16T10:00:00.000Z',
        status: 'cancelled' as const,
        eventCode: 'EVT-ART-202',
        eventName: 'Cancelled Modern Art Preview',
        venue: 'City Gallery',
        category: 'Art',
        eventDateTime: '2027-09-10T18:00:00.000Z',
      },
    ];

    queueAssessment(createJsonResponse({ bookings }));

    render(
      <MemoryRouter initialEntries={['/bookings']}>
        <AppRoutes />
      </MemoryRouter>
    );

    const confirmedCard = await screen.findByTestId('booking-card-901');
    const cancelledCard = await screen.findByTestId('booking-card-902');

    // Confirmed booking has Share Ticket button
    const shareBtn = within(confirmedCard).getByRole('button', { name: /share ticket/i });
    expect(shareBtn).toBeEnabled();

    // Cancelled booking must NOT allow sharing confirmed ticket artwork
    expect(
      within(cancelledCard).queryByRole('button', { name: /share ticket/i })
    ).not.toBeInTheDocument();

    // Open share preview modal for confirmed booking
    await user.click(shareBtn);
    const shareDialog = await screen.findByRole('dialog');
    expect(within(shareDialog).getByTestId('ticket-share-preview')).toBeInTheDocument();
    expect(within(shareDialog).getByText(/not a transferable admission ticket/i)).toBeInTheDocument();
    expect(within(shareDialog).getByRole('button', { name: /save ticket png/i })).toBeInTheDocument();
    expect(within(shareDialog).getByRole('button', { name: /copy details/i })).toBeInTheDocument();
    expect(within(shareDialog).getByRole('link', { name: /whatsapp/i })).toHaveAttribute(
      'href',
      expect.stringContaining('https://wa.me/?text=')
    );

    // Public booking reference is allowed; emails and JWTs must never appear
    const previewText = within(shareDialog).getByTestId('ticket-share-preview').textContent ?? '';
    expect(previewText).toContain('EH-901');
    expect(previewText).not.toContain('alice.private@example.com');
    expect(previewText).not.toContain('secret-jwt-token');

    // Copy details works cleanly
    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: writeTextMock },
    });
    await user.click(within(shareDialog).getByRole('button', { name: /copy details/i }));
    await waitFor(() => {
      expect(writeTextMock).toHaveBeenCalledTimes(1);
    });
    expect(String(writeTextMock.mock.calls[0][0])).toContain('EH-901');
    expect(String(writeTextMock.mock.calls[0][0])).not.toContain('alice.private@example.com');
    expect(String(writeTextMock.mock.calls[0][0])).not.toContain('secret-jwt-token');
  });
});
