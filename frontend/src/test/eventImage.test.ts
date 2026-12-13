import { describe, expect, it } from 'vitest';
import { getEventMedia, resolveEventImage } from '../utils/eventMedia';

describe('resolveEventImage', () => {
  it('uses the event cover when one is stored and the category photo otherwise', () => {
    const music = getEventMedia('Music');
    expect(resolveEventImage('Music', 'https://images.example.test/jazz.jpg')).toEqual({
      src: 'https://images.example.test/jazz.jpg',
      fallbackGradient: music.fallbackGradient,
    });
    expect(resolveEventImage('Music', '  ')).toEqual({
      src: music.imageUrl,
      fallbackGradient: music.fallbackGradient,
    });
    expect(resolveEventImage('Music', null).fallbackGradient).toBe(music.fallbackGradient);
  });
});
