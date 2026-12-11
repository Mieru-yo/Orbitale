import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createApp } from '../src/app.js';
import { openDb } from '../src/db/index.js';

let db, server, base;

before(async () => {
  db = await openDb(process.env.TEST_DATABASE_URL ?? 'sqlite::memory:');
  server = createApp(db).listen(0);
  base = `http://localhost:${server.address().port}`;
});

after(async () => {
  server.closeAllConnections();
  server.close();
  await db.close();
});

async function send(method, path, body, headers = {}) {
  const res = await fetch(base + path, {
    method,
    headers: body ? { 'Content-Type': 'application/json', ...headers } : headers,
    body: body && JSON.stringify(body),
  });
  const text = await res.text();
  const json = res.headers.get('content-type')?.includes('json');
  return { status: res.status, headers: res.headers, body: json ? JSON.parse(text) : text };
}

const event = (changes) => ({
  name: 'Concert de test',
  venue: 'La Cigale, Paris',
  startsAt: '2030-05-01T20:00:00Z',
  capacity: 10,
  price: { amount: 2000, currency: 'EUR' },
  status: 'published',
  ...changes,
});

async function createEvent(changes) {
  const res = await send('POST', '/v2/events', event(changes));
  assert.equal(res.status, 201);
  return { ...res.body, etag: res.headers.get('etag') };
}

const order = (eventId, quantity = 1, headers) =>
  send('POST', '/v1/orders', { eventId, quantity, buyerEmail: 'alice@orbitale.test' }, headers);

const remaining = async (id) => (await send('GET', `/v2/events/${id}`)).body.remaining;

test('un événement créé peut être relu', async () => {
  const created = await send('POST', '/v2/events', event({ name: 'Nuit électro' }));
  assert.equal(created.status, 201);

  const read = await send('GET', created.headers.get('location'));
  assert.equal(read.status, 200);
  assert.deepEqual(read.body, created.body);
});

test('un champ inconnu est refusé en 422', async () => {
  const res = await send('POST', '/v2/events', event({ soldOut: true }));
  assert.equal(res.status, 422);
  assert.match(res.headers.get('content-type'), /application\/problem\+json/);
  assert.match(res.body.errors[0].message, /soldOut/);
});

test('un If-Match périmé est refusé en 412', async () => {
  const { id, etag } = await createEvent();
  const first = await send('PATCH', `/v2/events/${id}`, { venue: 'Bercy' }, { 'If-Match': etag });
  const second = await send('PATCH', `/v2/events/${id}`, { venue: 'Olympia' }, { 'If-Match': etag });
  assert.equal(first.status, 200);
  assert.equal(second.status, 412);
  assert.equal((await send('GET', `/v2/events/${id}`)).body.venue, 'Bercy');
});

test('six commandes simultanées pour trois places : trois 201 et trois 409', async () => {
  const { id } = await createEvent({ capacity: 3 });
  const results = await Promise.all(Array.from({ length: 6 }, () => order(id)));
  assert.deepEqual(results.map((res) => res.status).sort(), [201, 201, 201, 409, 409, 409]);
  assert.equal(await remaining(id), 0);
});

test('rejouer une commande avec la même clé ne la crée pas deux fois', async () => {
  const { id } = await createEvent();
  const key = { 'Idempotency-Key': randomUUID() };
  const first = await order(id, 2, key);
  const replay = await order(id, 2, key);
  assert.equal(replay.status, 201);
  assert.equal(replay.body.id, first.body.id);
  assert.equal(replay.headers.get('idempotent-replayed'), 'true');
  assert.equal(await remaining(id), 8);
});

test('une commande renvoie ses billets', async () => {
  const { id } = await createEvent();
  const { status, body } = await order(id, 3);
  assert.equal(status, 201);
  assert.equal(body.tickets.length, 3);
  assert.equal(new Set(body.tickets.map((ticket) => ticket.code)).size, 3);
  assert.ok(body.tickets.every((ticket) => ticket.orderId === body.id && ticket.status === 'valid'));
});

test('un événement vendu ne peut pas être supprimé', async () => {
  const { id } = await createEvent();
  await order(id);
  assert.equal((await send('DELETE', `/v2/events/${id}`)).status, 409);
});

test('annuler une commande libère ses places une seule fois', async () => {
  const { id } = await createEvent();
  const { body } = await order(id, 2);
  for (let i = 0; i < 2; i++) {
    assert.equal((await send('PATCH', `/v1/orders/${body.id}`, { status: 'cancelled' })).status, 200);
    assert.equal(await remaining(id), 10);
  }
});

test('un événement créé en v2 se lit en v1', async () => {
  const { id } = await createEvent({ name: 'Nuit électro' });
  const { body } = await send('GET', `/v1/events/${id}`);
  assert.equal(body.title, 'Nuit électro');
  assert.equal(body.price, 2000);
});

test('les curseurs parcourent la liste sans doublon ni oubli', async () => {
  const tag = randomUUID();
  const ids = [];
  for (let i = 0; i < 5; i++) ids.push((await createEvent({ name: `${tag} ${i}` })).id);

  const seen = [];
  let cursor = '';
  while (cursor !== null) {
    const { body } = await send('GET', `/v2/events?limit=2&q=${tag}${cursor && `&cursor=${cursor}`}`);
    seen.push(...body.data.map((ev) => ev.id));
    cursor = body.page.nextCursor;
  }
  assert.deepEqual(seen, ids.sort());
});

test('supprimer un événement pendant une vente ne provoque pas de 500', async () => {
  for (let i = 0; i < 20; i++) {
    const { id } = await createEvent();
    const [sale, removal] = await Promise.all([order(id), send('DELETE', `/v2/events/${id}`)]);
    assert.ok([204, 409].includes(removal.status), `suppression : ${removal.status}`);
    assert.equal(sale.status === 201, removal.status === 409);
  }
});

test('un caractère nul est refusé, pas une erreur 500', async () => {
  assert.equal((await send('POST', '/v2/events', event({ name: 'abc\u0000' }))).status, 422);
  assert.equal((await send('GET', '/v2/events?q=a%00')).status, 422);
  for (const path of ['/v2/events/%00', '/v1/orders/%00', '/v1/tickets/%00']) {
    assert.equal((await send('GET', path)).status, 404, path);
  }
});

test('une URL mal encodée est refusée en 400', async () => {
  const res = await send('GET', '/v2/events/%zz');
  assert.equal(res.status, 400);
  assert.match(res.headers.get('content-type'), /application\/problem\+json/);
});

test('une méthode non prévue reçoit 405 et la liste des méthodes', async () => {
  const res = await send('PUT', '/v2/events');
  assert.equal(res.status, 405);
  assert.equal(res.headers.get('allow'), 'GET, HEAD, POST, OPTIONS');
});

test('un corps illisible est refusé en 400 ou 415', async () => {
  const headers = { 'Content-Type': 'application/json; charset=foo' };
  assert.equal((await send('POST', '/v2/events', event(), headers)).status, 415);
  assert.equal((await send('POST', '/v2/events', event(), { 'Content-Encoding': 'foo' })).status, 415);
  assert.equal((await send('POST', '/v2/events', event(), { 'Content-Encoding': 'gzip' })).status, 400);
});

test('une date impossible est refusée en 422', async () => {
  for (const startsAt of ['demain', '2027-13-01T00:00:00Z', '9999-12-31T23:59:59-10:00']) {
    const res = await send('POST', '/v2/events', event({ startsAt }));
    assert.equal(res.status, 422, startsAt);
    assert.equal(res.body.errors.length, 1);
  }
});

test('les espaces comptent dans la longueur maximale', async () => {
  assert.equal((await send('POST', '/v2/events', event({ venue: `${' '.repeat(120)}Bercy` }))).status, 422);
  assert.equal((await createEvent({ venue: '  Bercy ' })).venue, 'Bercy');
});
