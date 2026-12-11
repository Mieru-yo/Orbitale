// Routes des commandes et billets.
import { Router } from 'express';
import { allowOnly, validateBody, validateId, validateIdempotencyKey } from '../middleware/validate.js';
import { OrderCreate, OrderPatch } from '../schemas.js';
import { toOrder, toTicket } from '../services/orders.js';

export function ordersRouter(orders, idempotency) {
  const r = Router();
  r.param('id', validateId);

  r.post('/orders', validateIdempotencyKey, validateBody(OrderCreate), async (req, res) => {
    const createOrder = async () => {
      const order = await orders.create(req.body);
      return { status: 201, headers: { Location: `/v1/orders/${order.id}` }, body: toOrder(order) };
    };
    const key = req.get('Idempotency-Key');
    const response = key
      ? await idempotency.run({ key, scope: req.body.buyerEmail, body: req.body }, createOrder)
      : await createOrder();

    if (response.replayed) res.set('Idempotent-Replayed', 'true');
    res.status(response.status).set(response.headers).json(response.body);
  });

  r.get('/orders/:id', async (req, res) => {
    res.json(toOrder(await orders.get(req.params.id)));
  });

  r.patch('/orders/:id', validateBody(OrderPatch), async (req, res) => {
    res.json(toOrder(await orders.cancel(req.params.id)));
  });

  r.get('/orders/:id/tickets', async (req, res) => {
    const order = await orders.get(req.params.id);
    res.json({ data: order.tickets.map(toTicket) });
  });

  r.get('/tickets/:id', async (req, res) => {
    res.json(toTicket(await orders.getTicket(req.params.id)));
  });

  r.all('/orders', allowOnly('POST'));
  r.all('/orders/:id', allowOnly('GET', 'HEAD', 'PATCH'));
  r.all('/orders/:id/tickets', allowOnly('GET', 'HEAD'));
  r.all('/tickets/:id', allowOnly('GET', 'HEAD'));

  return r;
}
