// Couche routes : traduit HTTP <-> appels de service. Aucune règle métier ici.
import { createHash } from 'node:crypto';
import { Router } from 'express';
import { notAcceptable, preconditionRequired } from '../errors.js';
import { validateBody, validateQuery } from '../middleware/validate.js';
import { EventQuery } from '../schemas.js';
import { etagOf } from '../services/events.js';
import { toXml } from '../xml.js';

const hashEtag = (body) => `"${createHash('sha256').update(JSON.stringify(body)).digest('hex').slice(0, 32)}"`;

// If-None-Match peut contenir plusieurs ETag, ou *
function sendCacheable(req, res, etag, send) {
  const known = (req.get('If-None-Match') ?? '').split(',').map((value) => value.trim().replace(/^W\//, ''));
  res.set('ETag', etag);
  if (known.includes(etag) || known.includes('*')) return res.status(304).end();
  send();
}

// Même URL que la requête, filtres compris, avec le curseur de la page suivante
function nextUrl(req, cursor) {
  const url = new URL(req.originalUrl, 'http://localhost');
  url.searchParams.set('cursor', cursor);
  return url.pathname + url.search;
}

// Les deux versions partagent le même service : seuls les schémas et la représentation changent
export function eventsRouter(events, version) {
  const r = Router();

  r.get('/', validateQuery(EventQuery), async (req, res) => {
    const { events: rows, nextCursor } = await events.list(req.validQuery);
    const body = { data: rows.map(version.represent), page: { limit: req.validQuery.limit, nextCursor } };
    if (nextCursor) res.append('Link', `<${nextUrl(req, nextCursor)}>; rel="next"`);
    sendCacheable(req, res, hashEtag(body), () => res.json(body));
  });

  r.get('/:id', async (req, res) => {
    const ev = await events.get(req.params.id);
    const body = version.represent(ev);
    res.format({
      'application/json': () => sendCacheable(req, res, etagOf(ev), () => res.json(body)),
      'application/xml': () => sendCacheable(req, res, etagOf(ev), () => res.send(toXml('event', body))),
      default: () => {
        throw notAcceptable();
      },
    });
  });

  r.post('/', validateBody(version.create), async (req, res) => {
    const ev = await events.create(version.toInput(req.body));
    res.status(201).location(`${req.baseUrl}/${ev.id}`).set('ETag', etagOf(ev)).json(version.represent(ev));
  });

  r.patch('/:id', validateBody(version.patch), async (req, res) => {
    const etag = req.get('If-Match');
    if (!etag) throw preconditionRequired();
    const ev = await events.update(req.params.id, version.toInput(req.body), etag);
    res.set('ETag', etagOf(ev)).json(version.represent(ev));
  });

  r.delete('/:id', async (req, res) => {
    await events.remove(req.params.id);
    res.status(204).end();
  });

  return r;
}
