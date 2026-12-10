// Couche service des commandes et billets.
import { randomUUID, randomBytes } from 'node:crypto';
import { conflict, invalidField, notFound } from '../errors.js';

// Code de billet lisible par une borne : ORB- suivi de 12 caractères hexadécimaux
export const ticketCode = () => 'ORB-' + randomBytes(6).toString('hex').toUpperCase();

export function toTicket(ticket) {
  return {
    id: ticket.id,
    orderId: ticket.order_id,
    eventId: ticket.event_id,
    code: ticket.code,
    status: ticket.status,
    usedAt: ticket.used_at ?? null,
  };
}

export function toOrder(order) {
  return {
    id: order.id,
    eventId: order.event_id,
    buyerEmail: order.buyer_email,
    quantity: order.quantity,
    total: order.total_cents,
    currency: order.currency,
    status: order.status,
    createdAt: order.created_at,
    tickets: order.tickets.map(toTicket),
  };
}

async function findOrder(db, id) {
  const order = await db.get('SELECT * FROM orders WHERE id = ?', [id]);
  if (!order) return undefined;
  const tickets = await db.all('SELECT * FROM tickets WHERE order_id = ? ORDER BY code', [id]);
  return { ...order, tickets };
}

export function ordersService(db) {
  return {
    async create({ eventId, quantity, buyerEmail }) {
      return db.tx(async (tx) => {
        const ev = await tx.get('SELECT * FROM events WHERE id = ?', [eventId]);
        if (!ev) throw invalidField('eventId', 'Événement inconnu');
        if (ev.status !== 'published') throw invalidField('eventId', "L'événement n'est pas en vente");

        // Contrôle et réservation en une seule instruction, pour ne pas survendre.
        // La version change aussi : les places restantes font partie de l'événement renvoyé.
        const { changes } = await tx.run(
          'UPDATE events SET sold = sold + ?, version = version + 1 WHERE id = ? AND sold + ? <= capacity',
          [quantity, eventId, quantity],
        );
        if (changes === 0) throw conflict('Il ne reste pas assez de places');

        const orderId = randomUUID();
        await tx.run(
          `INSERT INTO orders (id, event_id, buyer_email, quantity, total_cents, currency, status, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          [orderId, eventId, buyerEmail, quantity, ev.price_cents * quantity, ev.currency, 'paid', new Date().toISOString()],
        );
        for (let i = 0; i < quantity; i++) {
          await tx.run('INSERT INTO tickets (id, order_id, event_id, code) VALUES (?, ?, ?, ?)', [
            randomUUID(),
            orderId,
            eventId,
            ticketCode(),
          ]);
        }
        return findOrder(tx, orderId);
      });
    },

    async get(id) {
      const order = await findOrder(db, id);
      if (!order) throw notFound('Commande');
      return order;
    },

    async cancel(id) {
      return db.tx(async (tx) => {
        const order = await findOrder(tx, id);
        if (!order) throw notFound('Commande');
        if (order.tickets.some((ticket) => ticket.status === 'used')) throw conflict('Un billet de cette commande a déjà été utilisé');

        // La condition sur le statut évite de libérer les places deux fois
        const { changes } = await tx.run("UPDATE orders SET status = 'cancelled' WHERE id = ? AND status <> 'cancelled'", [id]);
        if (changes === 0) return order;

        await tx.run("UPDATE tickets SET status = 'cancelled' WHERE order_id = ?", [id]);
        await tx.run('UPDATE events SET sold = sold - ?, version = version + 1 WHERE id = ?', [order.quantity, order.event_id]);
        return findOrder(tx, id);
      });
    },

    async getTicket(id) {
      const ticket = await db.get('SELECT * FROM tickets WHERE id = ?', [id]);
      if (!ticket) throw notFound('Billet');
      return ticket;
    },
  };
}
