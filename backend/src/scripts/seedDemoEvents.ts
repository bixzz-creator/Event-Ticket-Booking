import dotenv from 'dotenv';
import { closeDatabase, getDatabase } from '../db/database';
import { createEvent, EventInput, findEventByCode } from '../db/eventRepository';

dotenv.config();

/**
 * Demo catalogue priced in Indian Rupees (INR).
 * Seed only creates missing DEMO-* rows — it never updates existing rows or bookings.
 */
const DEMO_EVENTS: EventInput[] = [
  {
    eventCode: 'DEMO-MUS-001',
    name: 'Midnight Jazz Sessions',
    venue: 'Harbor Jazz Club',
    category: 'Music',
    eventDateTime: '2027-04-12T20:00:00.000Z',
    ticketPrice: 1499,
    availableSeats: 60,
  },
  {
    eventCode: 'DEMO-TECH-002',
    name: 'Cloud & AI Builders Summit',
    venue: 'Metro Convention Center',
    category: 'Technology',
    eventDateTime: '2027-05-03T09:00:00.000Z',
    ticketPrice: 2999,
    availableSeats: 250,
  },
  {
    eventCode: 'DEMO-SPT-003',
    name: 'City Championship Cup Final',
    venue: 'National Stadium',
    category: 'Sports',
    eventDateTime: '2027-05-18T17:30:00.000Z',
    ticketPrice: 1999,
    availableSeats: 400,
  },
  {
    eventCode: 'DEMO-COM-004',
    name: 'Saturday Stand-Up Live',
    venue: 'Laugh Factory Downtown',
    category: 'Comedy',
    eventDateTime: '2027-06-05T21:00:00.000Z',
    ticketPrice: 799,
    availableSeats: 95,
  },
  {
    eventCode: 'DEMO-THT-005',
    name: 'The Phantom Symphony',
    venue: 'Royal Opera House',
    category: 'Theater',
    eventDateTime: '2027-06-22T19:30:00.000Z',
    ticketPrice: 1499,
    availableSeats: 120,
  },
  {
    eventCode: 'DEMO-FOD-006',
    name: 'Artisan Street Food Festival',
    venue: 'Waterfront Pavilion',
    category: 'Food & Drink',
    eventDateTime: '2027-07-10T12:00:00.000Z',
    ticketPrice: 499,
    availableSeats: 300,
  },
  {
    eventCode: 'DEMO-ART-007',
    name: 'Modern Light & Sculpture Expo',
    venue: 'Modern Art Museum',
    category: 'Art',
    eventDateTime: '2027-07-28T11:00:00.000Z',
    ticketPrice: 399,
    availableSeats: 150,
  },
  {
    eventCode: 'DEMO-BUS-008',
    name: 'Founders & Product Leadership Forum',
    venue: 'Skyline Conference Center',
    category: 'Business',
    eventDateTime: '2027-08-14T08:30:00.000Z',
    ticketPrice: 4999,
    availableSeats: 80,
  },
  {
    eventCode: 'DEMO-MUS-009',
    name: 'Electric Horizon Arena Tour (Sold Out)',
    venue: 'City Arena',
    category: 'Music',
    eventDateTime: '2027-09-02T19:00:00.000Z',
    ticketPrice: 3499,
    availableSeats: 0,
  },
  {
    eventCode: 'DEMO-FLM-010',
    name: 'Independent Cinema Premiere Night',
    venue: 'Grand Theater',
    category: 'Film',
    eventDateTime: '2027-09-19T18:30:00.000Z',
    ticketPrice: 349,
    availableSeats: 110,
  },
  {
    eventCode: 'DEMO-WEL-011',
    name: 'Sunrise Yoga in the Park',
    venue: 'Botanical Gardens',
    category: 'Wellness',
    eventDateTime: '2027-10-08T06:30:00.000Z',
    ticketPrice: 299,
    availableSeats: 75,
  },
  {
    eventCode: 'DEMO-TECH-012',
    name: 'Full-Stack Engineering Workshop',
    venue: 'Tech Hub Auditorium',
    category: 'Technology',
    eventDateTime: '2027-11-11T10:00:00.000Z',
    ticketPrice: 1999,
    availableSeats: 45,
  },
];

function seedDemoEvents(): void {
  try {
    getDatabase();

    let createdCount = 0;
    let skippedCount = 0;

    for (const event of DEMO_EVENTS) {
      const existing = findEventByCode(event.eventCode);
      if (existing) {
        skippedCount += 1;
        continue;
      }

      createEvent(event);
      createdCount += 1;
    }

    console.log(
      `Demo events seed complete: ${createdCount} created, ${skippedCount} already existed.`
    );
  } finally {
    closeDatabase();
  }
}

seedDemoEvents();
