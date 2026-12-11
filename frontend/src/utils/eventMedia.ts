/**
 * EventHub Curated Media Registry & Licensing Documentation
 *
 * All photography in this file is sourced from Unsplash under the Unsplash License:
 * - License: Unsplash License (https://unsplash.com/license)
 * - Usage Rights: Free to download, copy, modify, distribute, and use for commercial
 *   and non-commercial purposes without needing permission or attribution.
 * - Fallback: Every image entry pairs with a tailored dark CSS gradient rendered by
 *   `EventImage` if a network request fails or offline mode is active.
 */

export const MEDIA_LICENSE = {
  provider: 'Unsplash',
  licenseName: 'Unsplash License',
  licenseUrl: 'https://unsplash.com/license',
} as const;

export interface HeroSlide {
  id: string;
  eyebrow: string;
  title: string;
  subtitle: string;
  ctaLabel: string;
  imageUrl: string;
  sourceUrl: string;
  fallbackGradient: string;
}

export const HERO_SLIDES: HeroSlide[] = [
  {
    id: 'slide-concerts',
    eyebrow: 'LIVE IN ARENAS & CLUBS',
    title: 'FEEL THE STAGE COME ALIVE',
    subtitle:
      'Front-row energy for stadium tours, underground jazz nights, and symphony premieres across the city.',
    ctaLabel: 'Explore Live Events',
    imageUrl:
      'https://images.unsplash.com/photo-1501281668745-f7f57925c3b4?auto=format&fit=crop&w=1920&q=80',
    sourceUrl: 'https://unsplash.com/photos/crowd-in-front-of-stage-1501281668745',
    fallbackGradient: 'from-orange-950 via-zinc-950 to-black',
  },
  {
    id: 'slide-summits',
    eyebrow: 'SUMMITS & KEYNOTES',
    title: 'WHERE BIG IDEAS TAKE CENTER STAGE',
    subtitle:
      'Reserve seats for technology conferences, design forums, and leadership workshops with instant confirmation.',
    ctaLabel: 'Discover Conferences',
    imageUrl:
      'https://images.unsplash.com/photo-1540575467063-178a50c2df87?auto=format&fit=crop&w=1920&q=80',
    sourceUrl: 'https://unsplash.com/photos/conference-auditorium-1540575467063',
    fallbackGradient: 'from-amber-950 via-zinc-950 to-black',
  },
  {
    id: 'slide-sports',
    eyebrow: 'CHAMPIONSHIP NIGHTS',
    title: 'EVERY ROAR. EVERY SECOND. LIVE.',
    subtitle:
      'From packed national stadiums to championship finals, lock in verified seats before they sell out.',
    ctaLabel: 'Browse Sports & Finals',
    imageUrl:
      'https://images.unsplash.com/photo-1461896836934-ffe607ba8211?auto=format&fit=crop&w=1920&q=80',
    sourceUrl: 'https://unsplash.com/photos/stadium-track-sports-1461896836934',
    fallbackGradient: 'from-stone-900 via-zinc-950 to-black',
  },
  {
    id: 'slide-theater',
    eyebrow: 'ARTS, COMEDY & CINEMA',
    title: 'UNFORGETTABLE EVENINGS AFTER DARK',
    subtitle:
      'Curated stand-up showcases, opera premieres, art exhibitions, and exclusive midnight screenings.',
    ctaLabel: 'See All Experiences',
    imageUrl:
      'https://images.unsplash.com/photo-1507676184212-d03ab07a01bf?auto=format&fit=crop&w=1920&q=80',
    sourceUrl: 'https://unsplash.com/photos/theater-stage-lights-1507676184212',
    fallbackGradient: 'from-orange-900/80 via-zinc-950 to-black',
  },
];

export interface CategoryMedia {
  imageUrl: string;
  sourceUrl: string;
  fallbackGradient: string;
}

const CATEGORY_MEDIA_MAP: Record<string, CategoryMedia> = {
  music: {
    imageUrl:
      'https://images.unsplash.com/photo-1470229722913-7c0e2dbbafd3?auto=format&fit=crop&w=1000&q=80',
    sourceUrl: 'https://unsplash.com/photos/live-concert-crowd-1470229722913',
    fallbackGradient: 'from-orange-900/70 via-zinc-900 to-black',
  },
  technology: {
    imageUrl:
      'https://images.unsplash.com/photo-1505373877841-8d25f7d46678?auto=format&fit=crop&w=1000&q=80',
    sourceUrl: 'https://unsplash.com/photos/keynote-speaker-stage-1505373877841',
    fallbackGradient: 'from-amber-900/60 via-zinc-900 to-black',
  },
  sports: {
    imageUrl:
      'https://images.unsplash.com/photo-1574629810360-7efbbe195018?auto=format&fit=crop&w=1000&q=80',
    sourceUrl: 'https://unsplash.com/photos/stadium-pitch-night-1574629810360',
    fallbackGradient: 'from-orange-950 via-zinc-900 to-black',
  },
  comedy: {
    imageUrl:
      'https://images.unsplash.com/photo-1527224857830-43a7acc85260?auto=format&fit=crop&w=1000&q=80',
    sourceUrl: 'https://unsplash.com/photos/comedy-stage-microphone-1527224857830',
    fallbackGradient: 'from-red-950/70 via-zinc-900 to-black',
  },
  theater: {
    imageUrl:
      'https://images.unsplash.com/photo-1503095396549-807759245b35?auto=format&fit=crop&w=1000&q=80',
    sourceUrl: 'https://unsplash.com/photos/theater-performance-stage-1503095396549',
    fallbackGradient: 'from-amber-950 via-zinc-900 to-black',
  },
  'food & drink': {
    imageUrl:
      'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?auto=format&fit=crop&w=1000&q=80',
    sourceUrl: 'https://unsplash.com/photos/culinary-food-festival-1555939594',
    fallbackGradient: 'from-orange-900/60 via-stone-900 to-black',
  },
  art: {
    imageUrl:
      'https://images.unsplash.com/photo-1518998053901-5348d3961a04?auto=format&fit=crop&w=1000&q=80',
    sourceUrl: 'https://unsplash.com/photos/modern-art-gallery-1518998053901',
    fallbackGradient: 'from-stone-800 via-zinc-900 to-black',
  },
  business: {
    imageUrl:
      'https://images.unsplash.com/photo-1515187029135-18ee286d815b?auto=format&fit=crop&w=1000&q=80',
    sourceUrl: 'https://unsplash.com/photos/business-forum-panel-1515187029135',
    fallbackGradient: 'from-zinc-800 via-zinc-900 to-black',
  },
  film: {
    imageUrl:
      'https://images.unsplash.com/photo-1489599849927-2ee91cede3ba?auto=format&fit=crop&w=1000&q=80',
    sourceUrl: 'https://unsplash.com/photos/cinema-screening-hall-1489599849927',
    fallbackGradient: 'from-orange-950/80 via-zinc-900 to-black',
  },
  wellness: {
    imageUrl:
      'https://images.unsplash.com/photo-1506126613408-eca07ce68773?auto=format&fit=crop&w=1000&q=80',
    sourceUrl: 'https://unsplash.com/photos/sunrise-outdoor-wellness-1506126613408',
    fallbackGradient: 'from-amber-950/70 via-zinc-900 to-black',
  },
};

const DEFAULT_MEDIA: CategoryMedia = {
  imageUrl:
    'https://images.unsplash.com/photo-1492684223066-81342ee5ff30?auto=format&fit=crop&w=1000&q=80',
  sourceUrl: 'https://unsplash.com/photos/live-festival-lights-1492684223066',
  fallbackGradient: 'from-orange-950 via-zinc-900 to-black',
};

export function getEventMedia(category: string): CategoryMedia {
  return CATEGORY_MEDIA_MAP[category.trim().toLowerCase()] ?? DEFAULT_MEDIA;
}

export const EVENT_CATEGORY_OPTIONS: Array<{ value: string; label: string }> = [
  { value: 'Music', label: 'Music & Concerts' },
  { value: 'Technology', label: 'Technology & AI' },
  { value: 'Sports', label: 'Sports & Arenas' },
  { value: 'Comedy', label: 'Comedy & Stand-Up' },
  { value: 'Theater', label: 'Theater & Opera' },
  { value: 'Food & Drink', label: 'Food & Drink Festivals' },
  { value: 'Art', label: 'Art & Exhibitions' },
  { value: 'Business', label: 'Business & Leadership' },
  { value: 'Film', label: 'Film & Screenings' },
  { value: 'Wellness', label: 'Wellness & Outdoors' },
];
