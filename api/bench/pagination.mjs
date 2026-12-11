// Compare offset et curseur sur une page lointaine : node bench/pagination.mjs
import { randomUUID } from 'node:crypto';
import { openDb } from '../src/db/index.js';

const TOTAL = 50_000;
const SKIPPED = 45_000;
const RUNS = 50;

const db = await openDb('sqlite::memory:');
await db.tx(async (tx) => {
  for (let i = 0; i < TOTAL; i++) {
    const date = new Date(Date.UTC(2027, 0, 1) + i * 600_000).toISOString();
    await tx.run(
      `INSERT INTO events (id, title, venue, starts_at, capacity, price_cents, created_at, updated_at)
       VALUES (?, ?, 'Le Zénith, Paris', ?, 100, 2500, ?, ?)`,
      [randomUUID(), `Concert ${i}`, date, date, date],
    );
  }
});

const byOffset = (skipped) => db.all('SELECT * FROM events ORDER BY starts_at, id LIMIT 20 OFFSET ?', [skipped]);
const byCursor = (last) =>
  db.all('SELECT * FROM events WHERE (starts_at, id) > (?, ?) ORDER BY starts_at, id LIMIT 20', [last.starts_at, last.id]);

async function measure(query) {
  const start = performance.now();
  for (let i = 0; i < RUNS; i++) await query();
  return `${((performance.now() - start) / RUNS).toFixed(2)} ms`;
}

const last = (await byOffset(SKIPPED - 1))[0];

for (const index of ['avec index', 'sans index']) {
  if (index === 'sans index') await db.exec('DROP INDEX idx_events_starts');
  console.log(`${index} : offset ${await measure(() => byOffset(SKIPPED))}, curseur ${await measure(() => byCursor(last))}`);
}
