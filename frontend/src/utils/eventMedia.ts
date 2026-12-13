/**
 * EventHub Curated Media & Typography Licensing Registry
 *
 * Photography:
 * - Provider: Unsplash (https://unsplash.com)
 * - License: Unsplash License (https://unsplash.com/license)
 * - Usage Rights: Free for commercial and non-commercial use without permission or attribution.
 * - Fallback: Every entry pairs with a clean editorial color gradient rendered by `EventImage`
 *   if a remote photo fails to load.
 *
 * Typography:
 * - Anton: Vernon Adams via Google Fonts, SIL Open Font License 1.1 (https://scripts.sil.org/OFL)
 * - DM Sans: Colophon Foundry via Google Fonts, SIL Open Font License 1.1 (https://scripts.sil.org/OFL)
 */

export const MEDIA_LICENSE = {
  provider: 'Unsplash',
  licenseName: 'Unsplash License',
  licenseUrl: 'https://unsplash.com/license',
} as const;

export const FONT_LICENSES = [
  {
    family: 'Anton',
    foundry: 'Vernon Adams (Google Fonts)',
    license: 'SIL Open Font License 1.1',
    url: 'https://scripts.sil.org/OFL',
  },
  {
    family: 'DM Sans',
    foundry: 'Colophon Foundry (Google Fonts)',
    license: 'SIL Open Font License 1.1',
    url: 'https://scripts.sil.org/OFL',
  },
] as const;

export interface CategoryMedia {
  imageUrl: string;
  heroImageUrl: string;
  sourceUrl: string;
  fallbackGradient: string;
  headline: string;
  subtitle: string;
}

const CATEGORY_MEDIA_MAP: Record<string, CategoryMedia> = {
  music: {
    imageUrl:
      'https://images.unsplash.com/photo-1470229722913-7c0e2dbbafd3?auto=format&fit=crop&w=1000&q=80',
    heroImageUrl:
      'https://images.unsplash.com/photo-1470229722913-7c0e2dbbafd3?auto=format&fit=crop&w=1920&q=80',
    sourceUrl: 'https://unsplash.com/photos/live-concert-crowd-1470229722913',
    fallbackGradient: 'from-[#0D5C63] via-[#121316] to-[#121316]',
    headline: 'Arenas, jazz rooms, and electric encores.',
    subtitle: 'Step directly into live music nights with verified seats and instant confirmation.',
  },
  sports: {
    imageUrl:
      'https://images.unsplash.com/photo-1574629810360-7efbbe195018?auto=format&fit=crop&w=1000&q=80',
    heroImageUrl:
      'https://images.unsplash.com/photo-1574629810360-7efbbe195018?auto=format&fit=crop&w=1920&q=80',
    sourceUrl: 'https://unsplash.com/photos/stadium-pitch-night-1574629810360',
    fallbackGradient: 'from-[#0D5C63] via-[#0E0E10] to-[#0E0E10]',
    headline: 'Every roar under the stadium floodlights.',
    subtitle: 'From packed cup finals to rivalry showdowns, lock in your seat before kick-off.',
  },
  technology: {
    imageUrl:
      'https://images.unsplash.com/photo-1505373877841-8d25f7d46678?auto=format&fit=crop&w=1000&q=80',
    heroImageUrl:
      'https://images.unsplash.com/photo-1505373877841-8d25f7d46678?auto=format&fit=crop&w=1920&q=80',
    sourceUrl: 'https://unsplash.com/photos/keynote-speaker-stage-1505373877841',
    fallbackGradient: 'from-[#0D5C63] via-[#134247] to-[#0E0E10]',
    headline: 'Where builders and bold ideas take the stage.',
    subtitle: 'Keynotes, engineering summits, and hands-on workshops across emerging tech.',
  },
  comedy: {
    imageUrl:
      'https://images.unsplash.com/photo-1527224857830-43a7acc85260?auto=format&fit=crop&w=1000&q=80',
    heroImageUrl:
      'https://images.unsplash.com/photo-1527224857830-43a7acc85260?auto=format&fit=crop&w=1920&q=80',
    sourceUrl: 'https://unsplash.com/photos/comedy-stage-microphone-1527224857830',
    fallbackGradient: 'from-[#0D5C63] via-[#1E3B3E] to-[#121316]',
    headline: 'Late-night stand-up and unscripted laughs.',
    subtitle: 'Intimate brick-wall rooms and headliner comedy tours happening downtown.',
  },
  theater: {
    imageUrl:
      'https://images.unsplash.com/photo-1503095396549-807759245b35?auto=format&fit=crop&w=1000&q=80',
    heroImageUrl:
      'https://images.unsplash.com/photo-1503095396549-807759245b35?auto=format&fit=crop&w=1920&q=80',
    sourceUrl: 'https://unsplash.com/photos/theater-performance-stage-1503095396549',
    fallbackGradient: 'from-[#6B2D26] via-[#0E0E10] to-[#0E0E10]',
    headline: 'Curtain calls, symphonies, and dramatic premieres.',
    subtitle: 'Experience grand opera halls and contemporary stage productions up close.',
  },
  'food & drink': {
    imageUrl:
      'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?auto=format&fit=crop&w=1000&q=80',
    heroImageUrl:
      'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?auto=format&fit=crop&w=1920&q=80',
    sourceUrl: 'https://unsplash.com/photos/culinary-food-festival-1555939594',
    fallbackGradient: 'from-[#B45309] via-[#451A03] to-[#0E0E10]',
    headline: 'Open-fire tastings and waterfront night markets.',
    subtitle: 'Curated culinary festivals, artisan kitchens, and seasonal supper clubs.',
  },
  art: {
    imageUrl:
      'https://images.unsplash.com/photo-1518998053901-5348d3961a04?auto=format&fit=crop&w=1000&q=80',
    heroImageUrl:
      'https://images.unsplash.com/photo-1518998053901-5348d3961a04?auto=format&fit=crop&w=1920&q=80',
    sourceUrl: 'https://unsplash.com/photos/modern-art-gallery-1518998053901',
    fallbackGradient: 'from-[#44403C] via-[#1C1917] to-[#0E0E10]',
    headline: 'Light installations, galleries, and after-hours openings.',
    subtitle: 'Walk through contemporary sculpture expos and immersive museum showcases.',
  },
  business: {
    imageUrl:
      'https://images.unsplash.com/photo-1515187029135-18ee286d815b?auto=format&fit=crop&w=1000&q=80',
    heroImageUrl:
      'https://images.unsplash.com/photo-1515187029135-18ee286d815b?auto=format&fit=crop&w=1920&q=80',
    sourceUrl: 'https://unsplash.com/photos/business-forum-panel-1515187029135',
    fallbackGradient: 'from-[#0D5C63] via-[#1E293B] to-[#0E0E10]',
    headline: 'Founders, product leaders, and live conversations.',
    subtitle: 'Join executive panels, strategy forums, and candid networking sessions.',
  },
  film: {
    imageUrl:
      'https://images.unsplash.com/photo-1489599849927-2ee91cede3ba?auto=format&fit=crop&w=1000&q=80',
    heroImageUrl:
      'https://images.unsplash.com/photo-1489599849927-2ee91cede3ba?auto=format&fit=crop&w=1920&q=80',
    sourceUrl: 'https://unsplash.com/photos/cinema-screening-hall-1489599849927',
    fallbackGradient: 'from-[#312E81] via-[#18181B] to-[#0E0E10]',
    headline: '35mm premieres and director Q&A screenings.',
    subtitle: 'Independent cinema nights and festival selections on the big screen.',
  },
  wellness: {
    imageUrl:
      'https://images.unsplash.com/photo-1506126613408-eca07ce68773?auto=format&fit=crop&w=1000&q=80',
    heroImageUrl:
      'https://images.unsplash.com/photo-1506126613408-eca07ce68773?auto=format&fit=crop&w=1920&q=80',
    sourceUrl: 'https://unsplash.com/photos/sunrise-outdoor-wellness-1506126613408',
    fallbackGradient: 'from-[#0D5C63] via-[#115E59] to-[#0E0E10]',
    headline: 'Sunrise movement and restorative outdoor sessions.',
    subtitle: 'Guided park yoga, breathwork retreats, and community wellness mornings.',
  },
};

const DEFAULT_MEDIA: CategoryMedia = {
  imageUrl:
    'https://images.unsplash.com/photo-1492684223066-81342ee5ff30?auto=format&fit=crop&w=1000&q=80',
  heroImageUrl:
    'https://images.unsplash.com/photo-1492684223066-81342ee5ff30?auto=format&fit=crop&w=1920&q=80',
  sourceUrl: 'https://unsplash.com/photos/live-festival-lights-1492684223066',
  fallbackGradient: 'from-[#0D5C63] via-[#0E0E10] to-[#0E0E10]',
  headline: 'Unforgettable live experiences.',
  subtitle: 'Reserve verified seats with real-time availability.',
};

export function getEventMedia(category: string): CategoryMedia {
  return CATEGORY_MEDIA_MAP[category.trim().toLowerCase()] ?? DEFAULT_MEDIA;
}

/** Prefer the event cover, then the category photo. EventImage still paints the gradient if the file fails. */
export function resolveEventImage(
  category: string,
  coverImageUrl?: string | null
): { src: string; fallbackGradient: string } {
  const media = getEventMedia(category);
  const cover = typeof coverImageUrl === 'string' ? coverImageUrl.trim() : '';
  return {
    src: cover || media.imageUrl,
    fallbackGradient: media.fallbackGradient,
  };
}

export const EVENT_CATEGORY_OPTIONS: Array<{ value: string; label: string }> = [
  { value: 'Music', label: 'Music & Concerts' },
  { value: 'Sports', label: 'Sports & Arenas' },
  { value: 'Technology', label: 'Technology & AI' },
  { value: 'Comedy', label: 'Comedy & Stand-Up' },
  { value: 'Theater', label: 'Theater & Opera' },
  { value: 'Food & Drink', label: 'Food & Drink Festivals' },
  { value: 'Art', label: 'Art & Exhibitions' },
  { value: 'Business', label: 'Business & Leadership' },
  { value: 'Film', label: 'Film & Screenings' },
  { value: 'Wellness', label: 'Wellness & Outdoors' },
];

export interface DepthSceneLayer {
  id: string;
  category: string;
  label: string;
  imageUrl: string;
  fallbackGradient: string;
  headline: string;
  subtitle: string;
}

/**
 * All 10 category-wise full-screen event environments arranged for the
 * infinite-depth 3D background camera sequence.
 */
export const INFINITE_DEPTH_LAYERS: DepthSceneLayer[] = EVENT_CATEGORY_OPTIONS.map((option) => {
  const media = getEventMedia(option.value);
  return {
    id: `depth-${option.value.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
    category: option.value,
    label: option.label,
    imageUrl: media.heroImageUrl,
    fallbackGradient: media.fallbackGradient,
    headline: media.headline,
    subtitle: media.subtitle,
  };
});
