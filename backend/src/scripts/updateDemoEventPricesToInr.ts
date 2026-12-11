/**
 * Safe DEMO catalogue price update for realistic INR ticket prices.
 *
 * Updates only DEMO-* event ticket_price values by unique event_code.
 * NEVER modifies bookings.total_price (historical snapshots stay intact).
 * NEVER modifies non-DEMO / user-created events.
 * NEVER resets available_seats or deletes rows.
 *
 * Run manually: npx tsx src/scripts/updateDemoEventPricesToInr.ts
 */
import dotenv from 'dotenv';
import { closeDatabase, getDatabase } from '../db/database';

dotenv.config();

const DEMO_INR_PRICES: Record<string, number> = {
  'DEMO-MUS-001': 1499, // Midnight Jazz Sessions
  'DEMO-TECH-002': 2999, // Cloud & AI Builders Summit
  'DEMO-SPT-003': 1999, // City Championship Cup Final
  'DEMO-COM-004': 799, // Saturday Stand-Up Live
  'DEMO-THT-005': 1499, // The Phantom Symphony
  'DEMO-FOD-006': 499, // Artisan Street Food Festival
  'DEMO-ART-007': 399, // Modern Light & Sculpture Expo
  'DEMO-BUS-008': 4999, // Founders & Product Leadership Forum
  'DEMO-MUS-009': 3499, // Electric Horizon Arena Tour
  'DEMO-FLM-010': 349, // Independent Cinema Premiere Night
  'DEMO-WEL-011': 299, // Sunrise Yoga in the Park
  'DEMO-TECH-012': 1999, // Full-Stack Engineering Workshop
};

function updateDemoEventPricesToInr(): void {
  try {
    const db = getDatabase();
    const selectBookingCount = db.prepare(
      `SELECT COUNT(*) AS count FROM bookings WHERE event_id = ?`
    );
    const updatePrice = db.prepare(
      `UPDATE events SET ticket_price = ? WHERE event_code = ? AND ticket_price != ?`
    );
    const selectEvent = db.prepare(
      `SELECT id, event_code, name, ticket_price, available_seats FROM events WHERE event_code = ?`
    );

    let updated = 0;
    let unchanged = 0;
    let missing = 0;

    console.log('Updating DEMO-* event prices to realistic INR catalogue values.');
    console.log('Bookings.total_price, available_seats, and non-DEMO events will NOT be modified.\n');

    for (const [eventCode, inrPrice] of Object.entries(DEMO_INR_PRICES)) {
      const event = selectEvent.get(eventCode) as
        | {
            id: number;
            event_code: string;
            name: string;
            ticket_price: number;
            available_seats: number;
          }
        | undefined;

      if (!event) {
        missing += 1;
        console.log(`- ${eventCode}: not found (skipped)`);
        continue;
      }

      const bookingCount = (
        selectBookingCount.get(event.id) as { count: number }
      ).count;

      if (event.ticket_price === inrPrice) {
        unchanged += 1;
        console.log(
          `- ${eventCode} (${event.name}): already ₹${inrPrice} | seats=${event.available_seats} | bookings=${bookingCount}`
        );
        continue;
      }

      updatePrice.run(inrPrice, eventCode, inrPrice);
      updated += 1;
      console.log(
        `- ${eventCode} (${event.name}): ${event.ticket_price} → ₹${inrPrice} | seats=${event.available_seats} unchanged | ${bookingCount} booking snapshot(s) untouched`
      );
    }

    console.log(
      `\nDone. Updated ${updated}, unchanged ${unchanged}, missing ${missing}.`
    );
  } finally {
    closeDatabase();
  }
}

updateDemoEventPricesToInr();
