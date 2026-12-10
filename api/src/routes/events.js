// Couche routes : traduit HTTP <-> appels de service. Aucune règle métier ici.
import { Router } from 'express';
import { preconditionRequired } from '../errors.js';
import { validateBody, validateQuery } from '../middleware/validate.js';
import { EventCreate, EventPatch, EventQuery } from '../schemas.js';
import { etagOf, toEvent } from '../services/events.js';

// If-None-Match peut contenir plusieurs ETag, ou *
function sendCacheable(req, res, etag, body) {
  const known = (req.get('If-None-Match') ?? '').split(',').map((value) => value.trim().replace(/^W\//, ''));
  res.set('ETag', etag);
  if (known.includes(etag) || known.includes('*')) return res.status(304).end();
  res.json(body);
}

export function eventsRouter(events) {
  const r = Router();

  r.get('/', validateQuery(EventQuery), async (req, res) => {
    const rows = await events.list(req.validQuery);
    res.json({ data: rows.map(toEvent) });
  });

  r.get('/:id', async (req, res) => {
    const ev = await events.get(req.params.id);
    sendCacheable(req, res, etagOf(ev), toEvent(ev));
  });

  r.post('/', validateBody(EventCreate), async (req, res) => {
    const ev = await events.create(req.body);
    res.status(201).location(`/v1/events/${ev.id}`).set('ETag', etagOf(ev)).json(toEvent(ev));
  });

  r.patch('/:id', validateBody(EventPatch), async (req, res) => {
    const etag = req.get('If-Match');
    if (!etag) throw preconditionRequired();
    const ev = await events.update(req.params.id, req.body, etag);
    res.set('ETag', etagOf(ev)).json(toEvent(ev));
  });

  r.delete('/:id', async (req, res) => {
    await events.remove(req.params.id);
    res.status(204).end();
  });

  return r;
}
