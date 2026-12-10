// Couche service : mémorise la réponse d'une création pour la rejouer à l'identique.
import { createHash } from 'node:crypto';
import { idempotencyKeyReused, requestInProgress } from '../errors.js';

const LIFETIME_MS = 24 * 60 * 60 * 1000;

const hashOf = (body) => createHash('sha256').update(JSON.stringify(body)).digest('hex');

export function idempotencyService(db) {
  return {
    async run({ key, scope, body }, work) {
      const hash = hashOf(body);
      const expired = new Date(Date.now() - LIFETIME_MS).toISOString();
      await db.run('DELETE FROM idempotency_keys WHERE created_at < ?', [expired]);

      // La clé est réservée avant le travail : de deux requêtes simultanées, une seule passe
      const { changes } = await db.run(
        `INSERT INTO idempotency_keys (idem_key, scope, request_hash, created_at)
         VALUES (?, ?, ?, ?) ON CONFLICT DO NOTHING`,
        [key, scope, hash, new Date().toISOString()],
      );

      if (changes === 0) {
        const saved = await db.get('SELECT * FROM idempotency_keys WHERE idem_key = ? AND scope = ?', [key, scope]);
        if (saved && saved.request_hash !== hash) throw idempotencyKeyReused();
        if (!saved?.status) throw requestInProgress();
        return { status: saved.status, headers: JSON.parse(saved.headers), body: JSON.parse(saved.body), replayed: true };
      }

      let response;
      try {
        response = await work();
      } catch (err) {
        // Rien n'a été créé : le client peut réessayer avec la même clé
        await db.run('DELETE FROM idempotency_keys WHERE idem_key = ? AND scope = ?', [key, scope]);
        throw err;
      }
      await db.run('UPDATE idempotency_keys SET status = ?, headers = ?, body = ? WHERE idem_key = ? AND scope = ?', [
        response.status,
        JSON.stringify(response.headers),
        JSON.stringify(response.body),
        key,
        scope,
      ]);
      return response;
    },
  };
}
