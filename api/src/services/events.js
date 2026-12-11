// Couche service : les règles métier des événements, sans rien savoir d'Express ni de HTTP.
import { randomUUID } from 'node:crypto';
import { encodeCursor } from '../cursor.js';
import { conflict, notFound, preconditionFailed } from '../errors.js';

const now = () => new Date().toISOString();
const toUtc = (date) => new Date(date).toISOString();
const escapeLike = (text) => text.replace(/[\\%_]/g, '\\$&');

// Seuls ces champs du contrat sont modifiables, chacun avec sa colonne
const COLUMNS = {
  title: 'title',
  description: 'description',
  venue: 'venue',
  startsAt: 'starts_at',
  capacity: 'capacity',
  price: 'price_cents',
  currency: 'currency',
  status: 'status',
};

// Représentation exposée par l'API (contrat) ≠ ligne en base (snake_case, colonnes internes)
export function toEvent(ev) {
  return {
    id: ev.id,
    title: ev.title,
    description: ev.description ?? null,
    venue: ev.venue,
    startsAt: ev.starts_at,
    capacity: ev.capacity,
    remaining: ev.capacity - ev.sold,
    price: ev.price_cents,
    currency: ev.currency,
    status: ev.status,
    createdAt: ev.created_at,
    updatedAt: ev.updated_at,
  };
}

export const etagOf = (ev) => `"ev-${ev.id.slice(0, 8)}-v${ev.version}"`;

export function eventsService(db) {
  return {
    async list({ limit, cursor, status, from, to, q, sort }) {
      const desc = sort === '-startsAt';
      const conditions = [];
      const params = [];
      const where = (sql, ...values) => {
        conditions.push(sql);
        params.push(...values);
      };

      if (status) where('status = ?', status);
      if (from) where('starts_at >= ?', toUtc(from));
      if (to) where('starts_at <= ?', toUtc(to));
      if (q) where("LOWER(title) LIKE LOWER(?) ESCAPE '\\'", `%${escapeLike(q)}%`);
      // avec un OR, SQLite n'utilise pas bien l'index
      if (cursor) where(`(starts_at, id) ${desc ? '<' : '>'} (?, ?)`, cursor.startsAt, cursor.id);

      const direction = desc ? 'DESC' : 'ASC';
      const rows = await db.all(
        `SELECT * FROM events ${conditions.length ? `WHERE ${conditions.join(' AND ')}` : ''}
         ORDER BY starts_at ${direction}, id ${direction} LIMIT ?`,
        [...params, limit + 1], // une ligne de plus pour savoir s'il reste une page
      );
      const events = rows.slice(0, limit);
      return { events, nextCursor: rows.length > limit ? encodeCursor(events.at(-1)) : null };
    },

    async get(id) {
      const ev = await db.get('SELECT * FROM events WHERE id = ?', [id]);
      if (!ev) throw notFound('Événement');
      return ev;
    },

    async create(input) {
      const id = randomUUID();
      const createdAt = now();
      await db.run(
        `INSERT INTO events
           (id, title, description, venue, starts_at, capacity, price_cents, currency, status, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          id,
          input.title,
          input.description,
          input.venue,
          toUtc(input.startsAt),
          input.capacity,
          input.price,
          input.currency ?? 'EUR',
          input.status ?? 'draft',
          createdAt,
          createdAt,
        ],
      );
      return this.get(id);
    },

    async update(id, patch, etag) {
      const read = await this.get(id);
      if (etagOf(read) !== etag) throw preconditionFailed(etagOf(read));

      const values = patch.startsAt === undefined ? patch : { ...patch, startsAt: toUtc(patch.startsAt) };
      const fields = Object.keys(COLUMNS).filter((field) => values[field] !== undefined);
      const assignments = fields.map((field) => `${COLUMNS[field]} = ?`);

      let sql = `UPDATE events SET ${assignments.join(', ')}, updated_at = ?, version = version + 1 WHERE id = ? AND version = ?`;
      const params = [...fields.map((field) => values[field]), now(), id, read.version];
      if (patch.capacity !== undefined) {
        sql += ' AND sold <= ?';
        params.push(patch.capacity);
      }

      const { changes } = await db.run(sql, params);
      const current = await this.get(id);
      if (changes === 0) {
        if (current.version !== read.version) throw preconditionFailed(etagOf(current));
        throw conflict('La capacité ne peut pas être inférieure au nombre de billets déjà vendus');
      }
      return current;
    },

    async remove(id) {
      await db.tx(async (tx) => {
        // Cet UPDATE ne change rien, il verrouille la ligne pour attendre la fin d'une vente en cours
        const { changes } = await tx.run('UPDATE events SET version = version WHERE id = ?', [id]);
        if (changes === 0) throw notFound('Événement');
        const order = await tx.get('SELECT id FROM orders WHERE event_id = ? LIMIT 1', [id]);
        if (order) throw conflict('Des billets ont déjà été vendus pour cet événement');
        await tx.run('DELETE FROM events WHERE id = ?', [id]);
      });
    },
  };
}
