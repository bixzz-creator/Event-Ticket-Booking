import { motion, useReducedMotion } from 'framer-motion';
import { ArrowUpRight, Compass, Sparkles, Ticket, TicketCheck } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CategoryMarquee } from '../components/CategoryMarquee';
import { DisplayHeading } from '../components/DisplayHeading';
import { EventImage } from '../components/EventImage';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../services/api';
import { DiscoveryEvent } from '../types/discovery';
import { formatTicketPrice } from '../utils/currency';
import { getEventMedia } from '../utils/eventMedia';

interface PublicHighlights {
  featured: DiscoveryEvent[];
  trending: DiscoveryEvent[];
  upcoming: DiscoveryEvent[];
  categories: string[];
  cities: string[];
}

const FEATURED_CATEGORIES = [
  {
    key: 'Music',
    title: 'Music & Concerts',
    blurb: 'Stadium headliners, acoustic showcases, and late-night symphony halls.',
  },
  {
    key: 'Sports',
    title: 'Sports & Arenas',
    blurb: 'Championship showdowns, derby nights, and floodlit arena atmospheres.',
  },
  {
    key: 'Technology',
    title: 'Technology & AI',
    blurb: 'Live keynotes, engineering summits, and hands-on builder workshops.',
  },
  {
    key: 'Comedy',
    title: 'Comedy & Stand-Up',
    blurb: 'Unscripted late-night clubs and touring stand-up specials downtown.',
  },
  {
    key: 'Theater',
    title: 'Theater & Opera',
    blurb: 'Dramatic premieres, contemporary productions, and historic stage nights.',
  },
  {
    key: 'Food & Drink',
    title: 'Food & Drink Festivals',
    blurb: 'Chef-led night markets, open-fire tastings, and seasonal pop-ups.',
  },
] as const;

const HOW_IT_WORKS_STEPS = [
  {
    step: '01',
    title: 'Discover',
    icon: Compass,
    description:
      'Explore upcoming concerts, sports, comedy, theater, and workshops. Narrow listings by category, venue, date, or ticket price in seconds.',
  },
  {
    step: '02',
    title: 'Book',
    icon: TicketCheck,
    description:
      'Choose your seats with live seat-count availability and confirm your booking immediately with transparent pricing.',
  },
  {
    step: '03',
    title: 'Experience',
    icon: Sparkles,
    description:
      'Keep every confirmed pass organized inside My Bookings, share souvenir ticket cards with friends, or cancel prior to start time.',
  },
] as const;

/**
 * Original stylized EventHub mini-ticket graphic used as a tactile floating accent
 * alongside the overlapping hero photographs.
 */
function FloatingTicketStub({
  label,
  title,
  accent,
  className = '',
}: {
  label: string;
  title: string;
  accent: 'teal' | 'paper';
  className?: string;
}) {
  const isTeal = accent === 'teal';
  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none select-none rounded-[6px] border-[1.5px] border-[#121316] shadow-[4px_4px_0_#121316] ${
        isTeal ? 'bg-[#0D5C63] text-[#FFFCF7]' : 'bg-[#FFFCF7] text-[#121316]'
      } ${className}`}
    >
      <div className="flex items-stretch">
        <div className="px-3 py-2.5 sm:px-3.5 sm:py-3">
          <p
            className={`text-[10px] font-semibold uppercase tracking-[0.14em] ${
              isTeal ? 'text-[#68C6CE]' : 'text-[#0D5C63]'
            }`}
          >
            {label}
          </p>
          <p className="font-hero mt-0.5 text-base tracking-tight sm:text-lg">{title}</p>
        </div>
        <div
          className={`flex flex-col items-center justify-center border-l-[1.5px] border-dashed px-2.5 py-2 ${
            isTeal ? 'border-[#FFFCF7]/40' : 'border-[#121316]/30'
          }`}
        >
          <Ticket
            className={`h-4 w-4 ${isTeal ? 'text-[#F7F3EC]' : 'text-[#0D5C63]'}`}
            aria-hidden="true"
          />
          <span className="mt-1 text-[9px] font-bold uppercase tracking-widest opacity-80">
            PASS
          </span>
        </div>
      </div>
    </div>
  );
}

export function LandingPage() {
  const { isAuthenticated } = useAuth();
  const prefersReducedMotion = useReducedMotion();
  const [highlights, setHighlights] = useState<PublicHighlights | null>(null);

  const exploreDestination = isAuthenticated ? '/events' : '/login';
  const secondaryDestination = isAuthenticated ? '/bookings' : '/register';
  const secondaryLabel = isAuthenticated ? 'My Bookings' : 'Create Account';

  const concertMedia = getEventMedia('Music');
  const stadiumMedia = getEventMedia('Sports');
  const theaterMedia = getEventMedia('Theater');

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const data = await apiRequest<PublicHighlights>('/api/discovery/public-highlights', {
          method: 'GET',
          auth: false,
        });
        if (!cancelled) {
          setHighlights(data);
        }
      } catch {
        if (!cancelled) {
          setHighlights(null);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <main data-testid="landing-page" className="w-full overflow-x-clip bg-[#F7F3EC] text-[#121316]">
      {/* ===================================================================
          HERO SECTION — Warm Cream Editorial Canvas + Overlapping Photographs
         =================================================================== */}
      <section className="relative mx-auto max-w-7xl px-4 pb-12 pt-8 sm:px-6 sm:pb-16 sm:pt-12 lg:px-8 lg:pb-20 lg:pt-14">
        <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-8">
          {/* Left Hero Copy + Tactile CTAs */}
          <motion.div
            initial={prefersReducedMotion ? false : { opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, ease: 'easeOut' }}
            className="lg:col-span-6"
          >
            <span className="inline-flex items-center gap-2 rounded-[5px] border-[1.5px] border-[#121316] bg-[#FFFCF7] px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#0D5C63] shadow-[2.5px_2.5px_0_#121316]">
              <Ticket className="h-3.5 w-3.5" aria-hidden="true" />
              Live Events &middot; Verified Seats
            </span>

            <h1 className="font-hero mt-5 text-[clamp(2.8rem,9.2vw,5.4rem)] leading-[0.94] tracking-[-0.02em] text-[#121316]">
              <span className="block">YOUR CITY.</span>
              <span className="block">YOUR EVENTS.</span>
              <span className="mt-1.5 inline-flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
                <span>YOUR</span>
                <span className="headline-highlight-teal">MOMENTS.</span>
              </span>
            </h1>

            <p className="mt-5 max-w-xl text-base leading-relaxed text-[#555861] sm:text-lg">
              Discover live concerts, championship matches, stand-up nights, theater premieres, and
              weekend festivals happening around you — book verified seats in seconds with EventHub.
            </p>

            <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
              <Link
                to={exploreDestination}
                data-testid="landing-hero-cta"
                className="btn-eh btn-eh-primary h-12 px-7 text-sm sm:text-base"
              >
                <span>{isAuthenticated ? 'Explore Events' : 'Get Your Tickets'}</span>
                <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
              </Link>

              <Link
                to={secondaryDestination}
                className="btn-eh btn-eh-paper h-12 px-6 text-sm sm:text-base"
              >
                <span>{secondaryLabel}</span>
              </Link>
            </div>
          </motion.div>

          {/* Right Hero Visual — Original Overlapping Angled Event Photographs + Floating Ticket Passes */}
          <div className="relative mx-auto w-full max-w-xl lg:col-span-6 lg:max-w-none">
            <div className="relative mx-auto min-h-[340px] px-2 py-4 sm:min-h-[430px] sm:px-4 lg:min-h-[460px]">
              {/* Back-right angled stadium photo */}
              <motion.figure
                initial={prefersReducedMotion ? false : { opacity: 0, y: 18, rotate: 2 }}
                animate={{ opacity: 1, y: 0, rotate: 3.5 }}
                transition={{ duration: 0.42, delay: 0.08, ease: 'easeOut' }}
                className="absolute right-1 top-0 z-10 w-[56%] overflow-hidden rounded-[8px] border-[1.5px] border-[#121316] bg-[#FFFCF7] p-1.5 shadow-[5px_5px_0_#121316] sm:right-2 sm:w-[54%] sm:p-2"
              >
                <div className="aspect-[4/3] overflow-hidden rounded-[4px] bg-[#EFEAE0]">
                  <EventImage
                    src={stadiumMedia.imageUrl}
                    alt="Packed sports stadium under floodlights"
                    fallbackGradient={stadiumMedia.fallbackGradient}
                    className="h-full w-full object-cover"
                  />
                </div>
                <figcaption className="mt-1.5 flex items-center justify-between px-1 text-[11px] font-semibold uppercase tracking-wide text-[#121316]">
                  <span>Arena Sports</span>
                  <span className="text-[#0D5C63]">Live</span>
                </figcaption>
              </motion.figure>

              {/* Main foreground angled concert photo */}
              <motion.figure
                initial={prefersReducedMotion ? false : { opacity: 0, y: 16, rotate: -1 }}
                animate={{ opacity: 1, y: 0, rotate: -2.5 }}
                transition={{ duration: 0.4, ease: 'easeOut' }}
                className="relative z-20 mt-10 w-[70%] overflow-hidden rounded-[8px] border-[1.5px] border-[#121316] bg-[#FFFCF7] p-2 shadow-[6px_6px_0_#121316] sm:mt-12 sm:w-[68%] sm:p-2.5"
              >
                <div className="aspect-[16/11] overflow-hidden rounded-[4px] bg-[#EFEAE0]">
                  <EventImage
                    src={concertMedia.imageUrl}
                    alt="Crowd cheering at a live music concert"
                    fallbackGradient={concertMedia.fallbackGradient}
                    className="h-full w-full object-cover"
                  />
                </div>
                <figcaption className="mt-2 flex items-center justify-between px-1 text-xs font-semibold uppercase tracking-wide text-[#121316]">
                  <span>Live Music Nights</span>
                  <span className="rounded-[4px] bg-[#0D5C63] px-2 py-0.5 text-[10px] text-[#FFFCF7]">
                    EventHub
                  </span>
                </figcaption>
              </motion.figure>

              {/* Bottom-right overlapping theater photo */}
              <motion.figure
                initial={prefersReducedMotion ? false : { opacity: 0, y: 20, rotate: 0 }}
                animate={{ opacity: 1, y: 0, rotate: 2 }}
                transition={{ duration: 0.44, delay: 0.14, ease: 'easeOut' }}
                className="absolute bottom-1 right-2 z-30 w-[52%] overflow-hidden rounded-[8px] border-[1.5px] border-[#121316] bg-[#FFFCF7] p-1.5 shadow-[5px_5px_0_#121316] sm:bottom-2 sm:right-4 sm:w-[48%] sm:p-2"
              >
                <div className="aspect-[16/10] overflow-hidden rounded-[4px] bg-[#EFEAE0]">
                  <EventImage
                    src={theaterMedia.imageUrl}
                    alt="Stage performance in a historic theater"
                    fallbackGradient={theaterMedia.fallbackGradient}
                    className="h-full w-full object-cover"
                  />
                </div>
                <figcaption className="mt-1.5 flex items-center justify-between px-1 text-[11px] font-semibold uppercase tracking-wide text-[#121316]">
                  <span>Stage &amp; Theater</span>
                  <span className="text-[#0D5C63]">On Sale</span>
                </figcaption>
              </motion.figure>

              {/* Floating stylized EventHub ticket pass accents */}
              <motion.div
                initial={prefersReducedMotion ? false : { opacity: 0, y: 12 }}
                animate={
                  prefersReducedMotion
                    ? { opacity: 1, y: 0 }
                    : { opacity: 1, y: [0, -5, 0] }
                }
                transition={
                  prefersReducedMotion
                    ? { duration: 0.2 }
                    : {
                        opacity: { duration: 0.4, delay: 0.2 },
                        y: { duration: 4.5, repeat: Infinity, ease: 'easeInOut' },
                      }
                }
                className="absolute -bottom-1 left-1 z-40 -rotate-3 sm:bottom-3 sm:left-3"
              >
                <FloatingTicketStub
                  label="Admit One"
                  title="FRONT ROW ACCESS"
                  accent="teal"
                />
              </motion.div>

              <motion.div
                initial={prefersReducedMotion ? false : { opacity: 0, y: -10 }}
                animate={
                  prefersReducedMotion
                    ? { opacity: 1, y: 0 }
                    : { opacity: 1, y: [0, 4, 0] }
                }
                transition={
                  prefersReducedMotion
                    ? { duration: 0.2 }
                    : {
                        opacity: { duration: 0.4, delay: 0.24 },
                        y: { duration: 5.2, repeat: Infinity, ease: 'easeInOut' },
                      }
                }
                className="absolute left-3 top-0 z-30 hidden rotate-2 sm:block"
              >
                <FloatingTicketStub
                  label="Verified"
                  title="INSTANT PASS"
                  accent="paper"
                />
              </motion.div>
            </div>
          </div>
        </div>
      </section>

      {/* ===================================================================
          INFINITE EVENT CATEGORY TYPOGRAPHY MARQUEE
         =================================================================== */}
      <CategoryMarquee />

      {highlights &&
        ((highlights.featured?.length ?? 0) > 0 || (highlights.trending?.length ?? 0) > 0) && (
        <section className="mx-auto max-w-7xl space-y-10 px-4 py-12 sm:px-6 lg:px-8">
          {(highlights.featured?.length ?? 0) > 0 && (
            <div className="space-y-4">
              <DisplayHeading as="h2" size="section" highlight="Showcase">
                Featured
              </DisplayHeading>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {(highlights.featured ?? []).slice(0, 3).map((event) => (
                  <Link
                    key={event.id}
                    to={isAuthenticated ? `/events/${event.id}` : '/login'}
                    className="surface-card block overflow-hidden p-4 transition hover:-translate-y-0.5"
                  >
                    <p className="text-xs font-semibold uppercase text-[#0D5C63]">
                      {event.city || event.category}
                    </p>
                    <p className="font-hero mt-1 text-2xl uppercase leading-none">{event.name}</p>
                    <p className="mt-2 text-sm text-[#555861]">
                      {formatTicketPrice(event.ticketPrice)} · {event.venue}
                    </p>
                  </Link>
                ))}
              </div>
            </div>
          )}

          {(highlights.trending?.length ?? 0) > 0 && (
            <div className="space-y-4">
              <DisplayHeading as="h2" size="section" highlight="Now">
                Trending
              </DisplayHeading>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {(highlights.trending ?? []).slice(0, 3).map((event) => (
                  <Link
                    key={event.id}
                    to={isAuthenticated ? `/events/${event.id}` : '/login'}
                    className="surface-card block p-4 transition hover:-translate-y-0.5"
                  >
                    <p className="font-hero text-xl uppercase leading-none">{event.name}</p>
                    <p className="mt-2 text-sm text-[#555861]">
                      {event.city || 'India'} · {event.category}
                    </p>
                  </Link>
                ))}
              </div>
            </div>
          )}

          {(highlights.upcoming?.length ?? 0) > 0 && (
            <div className="space-y-4">
              <DisplayHeading as="h2" size="section" highlight="Soon">
                Upcoming
              </DisplayHeading>
              <div className="flex gap-3 overflow-x-auto pb-1">
                {(highlights.upcoming ?? []).slice(0, 6).map((event) => (
                  <Link
                    key={event.id}
                    to={isAuthenticated ? `/events/${event.id}` : '/login'}
                    className="min-w-[220px] rounded-[5px] border-[1.5px] border-[#121316] bg-[#FFFCF7] p-3 shadow-[3px_3px_0_#121316]"
                  >
                    <p className="font-semibold">{event.name}</p>
                    <p className="mt-1 text-xs text-[#555861]">{event.city}</p>
                  </Link>
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      {/* ===================================================================
          CATEGORY PHOTOGRAPHY SHOWCASE
         =================================================================== */}
      <section
        aria-labelledby="landing-categories-heading"
        className="mx-auto max-w-7xl px-4 py-14 sm:px-6 sm:py-16 lg:px-8 lg:py-20"
      >
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#0D5C63]">
              Curated Live Experiences
            </p>
            <h2
              id="landing-categories-heading"
              className="font-hero mt-1.5 text-3xl uppercase tracking-tight text-[#121316] sm:text-4xl"
            >
              Explore by category
            </h2>
          </div>

          <Link
            to={exploreDestination}
            className="btn-eh btn-eh-paper h-11 w-full px-5 text-sm sm:w-auto"
          >
            <span>Browse All Events</span>
            <ArrowUpRight className="h-4 w-4 text-[#0D5C63]" aria-hidden="true" />
          </Link>
        </div>

        <div className="mt-8 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 lg:gap-6">
          {FEATURED_CATEGORIES.map((category, index) => {
            const media = getEventMedia(category.key);
            return (
              <motion.article
                key={category.key}
                initial={prefersReducedMotion ? false : { opacity: 0, y: 12 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.15 }}
                transition={{
                  duration: 0.28,
                  delay: Math.min(index * 0.04, 0.16),
                  ease: 'easeOut',
                }}
                className="group surface-card flex flex-col overflow-hidden transition-transform duration-150 hover:-translate-y-0.5"
              >
                <div className="relative h-48 overflow-hidden border-b-[1.5px] border-[#121316] bg-[#EFEAE0]">
                  <EventImage
                    src={media.imageUrl}
                    alt={category.title}
                    fallbackGradient={media.fallbackGradient}
                    className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#121316]/50 via-transparent to-transparent" />
                  <span className="absolute left-3 top-3 rounded-[5px] border border-[#121316]/20 bg-[#FFFCF7] px-2.5 py-1 text-xs font-semibold text-[#121316]">
                    {category.key}
                  </span>
                </div>

                <div className="flex flex-1 flex-col justify-between p-5">
                  <div>
                    <DisplayHeading as="h3" size="card" className="text-2xl">
                      {category.title}
                    </DisplayHeading>
                    <p className="mt-2 text-sm leading-relaxed text-[#555861]">
                      {category.blurb}
                    </p>
                  </div>

                  <div className="mt-4 pt-3 border-t border-[#121316]/12">
                    <Link
                      to={exploreDestination}
                      className="inline-flex min-h-10 items-center gap-1.5 text-sm font-semibold text-[#0D5C63] transition-colors hover:text-[#121316]"
                    >
                      <span>{isAuthenticated ? 'View upcoming shows' : 'Sign in to explore'}</span>
                      <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                    </Link>
                  </div>
                </div>
              </motion.article>
            );
          })}
        </div>
      </section>

      {(highlights?.cities?.length ?? 0) > 0 && (
        <section className="mx-auto max-w-7xl px-4 pb-14 sm:px-6 lg:px-8">
          <h2 className="font-hero text-3xl uppercase tracking-tight text-[#121316] sm:text-4xl">
            Explore by city
          </h2>
          <div className="mt-5 flex flex-wrap gap-3">
            {(highlights?.cities ?? []).map((city) => (
              <Link
                key={city}
                to={isAuthenticated ? '/events' : '/login'}
                className="rounded-[5px] border-[1.5px] border-[#121316] bg-[#FFFCF7] px-4 py-2 text-sm font-semibold shadow-[3px_3px_0_#121316]"
              >
                {city}
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* ===================================================================
          HOW IT WORKS — DISCOVER · BOOK · EXPERIENCE
         =================================================================== */}
      <section
        aria-labelledby="landing-how-it-works-heading"
        className="border-y-[1.5px] border-[#121316]/15 bg-[#EFEAE0]/60 py-14 sm:py-16 lg:py-20"
      >
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#0D5C63]">
              Simple From Start To Encore
            </p>
            <DisplayHeading
              as="h2"
              id="landing-how-it-works-heading"
              size="page"
              highlight="Works"
              className="mt-1.5"
            >
              How It
            </DisplayHeading>
            <p className="mt-3 text-sm leading-relaxed text-[#555861] sm:text-base">
              No complicated checkout hoops — browse live listings, reserve your seats, and keep
              every ticket ready when doors open.
            </p>
          </div>

          <div className="mt-8 grid grid-cols-1 gap-5 md:grid-cols-3 lg:gap-6">
            {HOW_IT_WORKS_STEPS.map((item) => {
              const Icon = item.icon;
              return (
                <article key={item.step} className="surface-card flex flex-col p-6">
                  <div className="flex items-center justify-between gap-3">
                    <span className="font-hero text-3xl text-[#0D5C63]">{item.step}</span>
                    <span className="inline-flex h-11 w-11 items-center justify-center rounded-[5px] border-[1.5px] border-[#121316] bg-[#0D5C63] text-[#FFFCF7]">
                      <Icon className="h-5 w-5" aria-hidden="true" />
                    </span>
                  </div>

                  <DisplayHeading as="h3" size="card" className="mt-5 text-2xl">
                    {item.title}
                  </DisplayHeading>
                  <p className="mt-2.5 text-sm leading-relaxed text-[#555861]">
                    {item.description}
                  </p>
                </article>
              );
            })}
          </div>
        </div>
      </section>

      {/* ===================================================================
          FINAL CALL-TO-ACTION BAND
         =================================================================== */}
      <section
        aria-labelledby="landing-final-cta-heading"
        className="mx-auto max-w-7xl px-4 py-14 sm:px-6 sm:py-16 lg:px-8 lg:py-20"
      >
        <div className="relative overflow-hidden rounded-[8px] border-[1.5px] border-[#121316] bg-[#0D5C63] p-6 text-[#FFFCF7] shadow-[6px_6px_0_#121316] sm:p-10 lg:p-12">
          <div className="relative z-10 flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
            <div className="max-w-2xl">
              <span className="inline-flex items-center rounded-[4px] border border-[#FFFCF7]/25 bg-[#121316] px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#F7F3EC]">
                Doors Open Soon
              </span>
              <h2
                id="landing-final-cta-heading"
                className="font-hero mt-4 text-[clamp(2.1rem,5.5vw,3.6rem)] leading-[0.96] tracking-[-0.02em] text-[#FFFCF7]"
              >
                READY FOR YOUR NEXT{' '}
                <span className="inline-block bg-[#121316] px-2.5 py-0.5 text-[#F7F3EC]">
                  LIVE NIGHT?
                </span>
              </h2>
              <p className="mt-3 max-w-xl text-sm leading-relaxed text-[#F7F3EC]/88 sm:text-base">
                Create your EventHub account or sign in to browse upcoming shows, check real-time
                seat availability, and reserve your passes.
              </p>
            </div>

            <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap lg:shrink-0">
              <Link
                to={exploreDestination}
                className="btn-eh btn-eh-on-dark h-12 px-7 text-sm sm:text-base"
              >
                <span>Explore Events</span>
                <ArrowUpRight className="h-4 w-4 text-[#0D5C63]" aria-hidden="true" />
              </Link>

              <Link
                to={secondaryDestination}
                className="btn-eh h-12 border-[#FFFCF7] bg-[#121316] px-6 text-sm text-[#FFFCF7] shadow-[4px_4px_0_#000000] hover:bg-[#1e2026] sm:text-base"
              >
                <span>{secondaryLabel}</span>
              </Link>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}
