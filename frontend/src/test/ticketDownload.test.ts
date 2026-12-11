import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  buildShareableTicketText,
  createTicketSaveLock,
  saveTicketImage,
  type SaveTicketOutcome,
  type ShareableTicketData,
} from '../utils/ticketShare';

const FULL_TICKET: ShareableTicketData = {
  eventName: 'Midnight Symphony at Grand Hall',
  category: 'Music',
  venue: 'Grand Symphony Hall',
  eventDateTime: '2027-08-20T14:00:00.000Z',
  ticketCount: 2,
  bookingReference: 'EH-901',
  status: 'confirmed',
  totalPrice: 2998,
};

const TINY_PNG =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

describe('Ticket download generation and mobile-compatible save', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('includes public booking fields in souvenir text without JWT, email, or passwords', () => {
    const text = buildShareableTicketText(FULL_TICKET);

    expect(text).toContain('Midnight Symphony at Grand Hall');
    expect(text).toContain('Grand Symphony Hall');
    expect(text).toContain('2 tickets');
    expect(text).toContain('EH-901');
    expect(text).toMatch(/confirmed/i);
    expect(text).toMatch(/₹|INR|2,998|2998/);
    expect(text.toLowerCase()).toContain('not a transferable admission ticket');

    expect(text).not.toContain('@');
    expect(text).not.toContain('Bearer');
    expect(text).not.toContain('password');
    expect(text).not.toContain('secret-jwt');
  });

  it('returns error when ticket image generation produced no data URL', async () => {
    const outcome = await saveTicketImage(null, FULL_TICKET);
    expect(outcome).toBe('error');
  });

  it('saves via Blob object URL download when the download attribute is supported', async () => {
    const createObjectURL = vi.fn(() => 'blob:ticket-png');
    const revokeObjectURL = vi.fn();
    vi.stubGlobal('URL', {
      ...URL,
      createObjectURL,
      revokeObjectURL,
    });

    const clickSpy = vi.fn();
    const originalCreateElement = document.createElement.bind(document);
    vi.spyOn(document, 'createElement').mockImplementation((tagName: string) => {
      const el = originalCreateElement(tagName);
      if (tagName.toLowerCase() === 'a') {
        Object.defineProperty(el, 'click', { value: clickSpy });
      }
      return el;
    });

    const outcome = await saveTicketImage(TINY_PNG, FULL_TICKET);
    expect(outcome).toBe('saved');
    expect(createObjectURL).toHaveBeenCalled();
    expect(clickSpy).toHaveBeenCalled();
  });

  it('falls back to native Web Share with a PNG file when direct download is unsupported', async () => {
    const shareMock = vi.fn().mockResolvedValue(undefined);
    const canShareMock = vi.fn().mockReturnValue(true);

    Object.defineProperty(navigator, 'share', {
      configurable: true,
      value: shareMock,
    });
    Object.defineProperty(navigator, 'canShare', {
      configurable: true,
      value: canShareMock,
    });

    // Force download path to fail by making anchor click throw.
    const originalCreateElement = document.createElement.bind(document);
    vi.spyOn(document, 'createElement').mockImplementation((tagName: string) => {
      const el = originalCreateElement(tagName);
      if (tagName.toLowerCase() === 'a') {
        Object.defineProperty(el, 'click', {
          value: () => {
            throw new Error('download attribute unsupported');
          },
        });
      }
      return el;
    });

    const createObjectURL = vi.fn(() => 'blob:ticket-png');
    const revokeObjectURL = vi.fn();
    vi.stubGlobal('URL', {
      ...URL,
      createObjectURL,
      revokeObjectURL,
    });

    const outcome = await saveTicketImage(TINY_PNG, FULL_TICKET, {
      preferShareFallback: true,
    });

    expect(outcome).toBe('shared');
    expect(shareMock).toHaveBeenCalled();
    const shareArg = shareMock.mock.calls[0]?.[0] as ShareData;
    expect(shareArg.files?.[0]).toBeInstanceOf(File);
    expect(shareArg.files?.[0]?.type).toBe('image/png');
  });

  it('handles missing Web Share and download APIs without throwing', async () => {
    Object.defineProperty(navigator, 'share', {
      configurable: true,
      value: undefined,
    });
    Object.defineProperty(navigator, 'canShare', {
      configurable: true,
      value: undefined,
    });

    vi.stubGlobal('URL', {
      createObjectURL: undefined,
      revokeObjectURL: undefined,
    });

    let outcome: SaveTicketOutcome | undefined;
    await expect(
      (async () => {
        outcome = await saveTicketImage(TINY_PNG, FULL_TICKET, {
          preferShareFallback: true,
        });
      })()
    ).resolves.toBeUndefined();

    expect(['opened', 'unsupported', 'error']).toContain(outcome);
  });

  it('prevents duplicate concurrent saves with an in-flight lock', async () => {
    const lock = createTicketSaveLock();
    expect(lock.isLocked()).toBe(false);

    let releaseSecond: (() => void) | undefined;
    const slowShare = new Promise<void>((resolve) => {
      releaseSecond = resolve;
    });

    const shareMock = vi
      .fn()
      .mockImplementationOnce(() => slowShare)
      .mockResolvedValueOnce(undefined);

    Object.defineProperty(navigator, 'share', {
      configurable: true,
      value: shareMock,
    });
    Object.defineProperty(navigator, 'canShare', {
      configurable: true,
      value: () => true,
    });

    const originalCreateElement = document.createElement.bind(document);
    vi.spyOn(document, 'createElement').mockImplementation((tagName: string) => {
      const el = originalCreateElement(tagName);
      if (tagName.toLowerCase() === 'a') {
        Object.defineProperty(el, 'click', {
          value: () => {
            throw new Error('force share fallback');
          },
        });
      }
      return el;
    });

    vi.stubGlobal('URL', {
      ...URL,
      createObjectURL: vi.fn(() => 'blob:ticket-png'),
      revokeObjectURL: vi.fn(),
    });

    const first = lock.run(() =>
      saveTicketImage(TINY_PNG, FULL_TICKET, { preferShareFallback: true })
    );
    const second = lock.run(() =>
      saveTicketImage(TINY_PNG, FULL_TICKET, { preferShareFallback: true })
    );

    await expect(second).resolves.toBe('busy');
    releaseSecond?.();
    await expect(first).resolves.toBe('shared');
    expect(shareMock).toHaveBeenCalledTimes(1);
  });
});
