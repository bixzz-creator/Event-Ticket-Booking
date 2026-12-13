/**
 * Additive fictional Phase 1 demo catalogue for Indian cities.
 * Content is clearly marked as fictional EventHub demo data.
 */

export interface Phase1DemoEvent {
  eventCode: string;
  name: string;
  venue: string;
  category: string;
  eventDateTime: string;
  ticketPrice: number;
  availableSeats: number;
  city: string;
  description: string;
  coverImageUrl: string;
  galleryImages: string[];
  organizerName: string;
  organizerInfo: string;
  performers: Array<{ name: string; role?: string }>;
  durationMinutes: number;
  ageRestriction: string;
  rules: string;
  cancellationPolicy: string;
  accessibilityInfo: string;
  faqs: Array<{ question: string; answer: string }>;
  isFeatured: boolean;
}

const unsplash = (id: string, w = 1600) =>
  `https://images.unsplash.com/${id}?auto=format&fit=crop&w=${w}&q=80`;

export const PHASE1_DEMO_EVENTS: Phase1DemoEvent[] = [
  {
    eventCode: 'EH-P1-MUM-JAZZ',
    name: 'Mumbai Harbour Jazz',
    venue: 'NCPA Theatre',
    category: 'Music',
    eventDateTime: '2027-03-14T14:00:00.000Z',
    ticketPrice: 1899,
    availableSeats: 180,
    city: 'Mumbai',
    description:
      'Fictional demo evening of harbour-side jazz arranged for EventHub. Not a real ticketed show.',
    coverImageUrl: unsplash('photo-1514525253161-7a46d19cd819'),
    galleryImages: [unsplash('photo-1470229722913-7c0e2dbbafd3', 900)],
    organizerName: 'Western Line Live (Demo)',
    organizerInfo: 'Fictional Mumbai promoter created for EventHub demos.',
    performers: [{ name: 'Rhea Kapoor Band', role: 'Headliner' }],
    durationMinutes: 140,
    ageRestriction: 'All ages',
    rules: 'No professional cameras. Gate closes 20 minutes after start.',
    cancellationPolicy: 'Full refund up to 48 hours before showtime (demo policy).',
    accessibilityInfo: 'Elevator access and wheelchair seating blocks available.',
    faqs: [
      { question: 'Is this a real event?', answer: 'No. This is fictional EventHub demo content.' },
      { question: 'Are food stalls open?', answer: 'Yes, foyer concessions open one hour before doors.' },
    ],
    isFeatured: true,
  },
  {
    eventCode: 'EH-P1-DEL-COMEDY',
    name: 'Delhi Midnight Laughs',
    venue: 'Epicentre Auditorium',
    category: 'Comedy',
    eventDateTime: '2027-03-20T15:30:00.000Z',
    ticketPrice: 999,
    availableSeats: 9,
    city: 'Delhi',
    description:
      'Fictional demo stand-up night in Delhi for EventHub discovery previews.',
    coverImageUrl: unsplash('photo-1527224857830-43a7acc85260'),
    galleryImages: [unsplash('photo-1516280440614-6697288d2306', 900)],
    organizerName: 'Capital Punch (Demo)',
    organizerInfo: 'Fictional comedy collective for EventHub.',
    performers: [{ name: 'Kabir Seth', role: 'Host' }],
    durationMinutes: 110,
    ageRestriction: '16+',
    rules: 'No heckling. Phones on silent.',
    cancellationPolicy: 'Credits valid for 7 days after cancellation (demo).',
    accessibilityInfo: 'Ground-floor accessible entry with companion seats.',
    faqs: [
      { question: 'Is parking available?', answer: 'Paid parking adjacent to the venue.' },
    ],
    isFeatured: true,
  },
  {
    eventCode: 'EH-P1-BLR-TECH',
    name: 'Bengaluru Builder Summit',
    venue: 'Palace Grounds Hall B',
    category: 'Technology',
    eventDateTime: '2027-04-02T04:30:00.000Z',
    ticketPrice: 2499,
    availableSeats: 320,
    city: 'Bengaluru',
    description:
      'Fictional demo tech summit covering product craft and AI tooling for EventHub.',
    coverImageUrl: unsplash('photo-1540575467063-178a50c2df87'),
    galleryImages: [unsplash('photo-1505373877841-8d25f7d46678', 900)],
    organizerName: 'Garden City Labs (Demo)',
    organizerInfo: 'Fictional conference organizer.',
    performers: [{ name: 'Ananya Iyer', role: 'Keynote' }],
    durationMinutes: 360,
    ageRestriction: '18+',
    rules: 'Badge required for entry. No solicitation on expo floor.',
    cancellationPolicy: '50% refund until 72 hours before start (demo).',
    accessibilityInfo: 'Accessible restrooms and quiet rooms on site.',
    faqs: [
      { question: 'Are sessions recorded?', answer: 'Selected keynotes are recorded for demo attendees.' },
    ],
    isFeatured: false,
  },
  {
    eventCode: 'EH-P1-CHN-CLASSICAL',
    name: 'Chennai Raga Evening',
    venue: 'Music Academy',
    category: 'Music',
    eventDateTime: '2027-04-11T13:00:00.000Z',
    ticketPrice: 1299,
    availableSeats: 140,
    city: 'Chennai',
    description: 'Fictional Carnatic fusion recital curated as EventHub demo inventory.',
    coverImageUrl: unsplash('photo-1511379938547-c1f69419868d'),
    galleryImages: [unsplash('photo-1460036521480-ff49c34ea7de', 900)],
    organizerName: 'South Stage Collective (Demo)',
    organizerInfo: 'Fictional Chennai arts organizer.',
    performers: [{ name: 'Asha Rao', role: 'Vocalist' }],
    durationMinutes: 150,
    ageRestriction: 'All ages',
    rules: 'No flash photography during performance.',
    cancellationPolicy: 'Refunds until 24 hours before (demo).',
    accessibilityInfo: 'Wheelchair ramps at east entrance.',
    faqs: [{ question: 'Dress code?', answer: 'Smart casual preferred.' }],
    isFeatured: true,
  },
  {
    eventCode: 'EH-P1-HYD-SPORTS',
    name: 'Hyderabad Arena Derby',
    venue: 'Gachibowli Stadium',
    category: 'Sports',
    eventDateTime: '2027-04-18T13:30:00.000Z',
    ticketPrice: 799,
    availableSeats: 0,
    city: 'Hyderabad',
    description: 'Fictional demo football derby fixture for sold-out indicator testing.',
    coverImageUrl: unsplash('photo-1574629810360-7efbbe195018'),
    galleryImages: [unsplash('photo-1431324155629-1a6deb1dec8d', 900)],
    organizerName: 'Deccan Sports Desk (Demo)',
    organizerInfo: 'Fictional sports promoter.',
    performers: [{ name: 'City XI vs State XI', role: 'Match' }],
    durationMinutes: 120,
    ageRestriction: 'All ages',
    rules: 'No outside beverages. Clear bag policy.',
    cancellationPolicy: 'No refunds after kickoff (demo).',
    accessibilityInfo: 'Accessible viewing platforms on west stand.',
    faqs: [{ question: 'Is this sold out?', answer: 'Yes in this demo dataset.' }],
    isFeatured: false,
  },
  {
    eventCode: 'EH-P1-PUN-FREE',
    name: 'Pune Community Open Mic',
    venue: 'FC Road Cultural Yard',
    category: 'Comedy',
    eventDateTime: '2027-03-28T13:00:00.000Z',
    ticketPrice: 0,
    availableSeats: 60,
    city: 'Pune',
    description: 'Fictional free open mic designed for EventHub free-event badges.',
    coverImageUrl: unsplash('photo-1493225457124-a3eb161ffa5f'),
    galleryImages: [unsplash('photo-1516280440614-6697288d2306', 900)],
    organizerName: 'Sahyadri Stories (Demo)',
    organizerInfo: 'Fictional community arts group.',
    performers: [{ name: 'Open Mic Collective', role: 'Hosts' }],
    durationMinutes: 90,
    ageRestriction: '12+',
    rules: 'Respect performers. Keep aisles clear.',
    cancellationPolicy: 'Free event — seats released 30 minutes before start if unused.',
    accessibilityInfo: 'Flat entry with portable ramp available on request.',
    faqs: [{ question: 'Do I need a ticket?', answer: 'Yes, free tickets still require booking in EventHub.' }],
    isFeatured: false,
  },
  {
    eventCode: 'EH-P1-KOL-THEATER',
    name: 'Kolkata River Stage',
    venue: 'Rabindra Sadan',
    category: 'Theater',
    eventDateTime: '2027-05-05T13:30:00.000Z',
    ticketPrice: 1099,
    availableSeats: 95,
    city: 'Kolkata',
    description: 'Fictional contemporary theater premiere for EventHub demo catalogues.',
    coverImageUrl: unsplash('photo-1503095396549-807759245b35'),
    galleryImages: [unsplash('photo-1460723237483-7a6dc9d0b212', 900)],
    organizerName: 'Hooghly House (Demo)',
    organizerInfo: 'Fictional theater company.',
    performers: [{ name: 'Ensemble Six', role: 'Cast' }],
    durationMinutes: 130,
    ageRestriction: '10+',
    rules: 'Latecomers seated at interval only.',
    cancellationPolicy: 'Exchangeable up to 12 hours before curtain (demo).',
    accessibilityInfo: 'Assisted listening devices at box office.',
    faqs: [{ question: 'Interval length?', answer: 'Fifteen minutes.' }],
    isFeatured: true,
  },
  {
    eventCode: 'EH-P1-GOA-FEST',
    name: 'Goa Cliffside Beats',
    venue: 'Vagator Amphitheatre',
    category: 'Music',
    eventDateTime: '2027-05-12T12:00:00.000Z',
    ticketPrice: 2999,
    availableSeats: 220,
    city: 'Goa',
    description: 'Fictional cliffside electronic festival used as EventHub cinematic demo content.',
    coverImageUrl: unsplash('photo-1459749411175-04bf5292ceea'),
    galleryImages: [unsplash('photo-1470225620780-dba8ba36b745', 900)],
    organizerName: 'Coastline Live (Demo)',
    organizerInfo: 'Fictional Goa festival organizer.',
    performers: [{ name: 'DJ Mira', role: 'Headliner' }],
    durationMinutes: 300,
    ageRestriction: '18+',
    rules: 'No glass bottles. Re-entry with wristband only.',
    cancellationPolicy: 'Weather postponements carry tickets forward (demo).',
    accessibilityInfo: 'Shuttle drop near accessible viewing deck.',
    faqs: [{ question: 'Are overnight stays included?', answer: 'No, tickets cover festival entry only.' }],
    isFeatured: true,
  },
];
