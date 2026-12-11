// La v1 des événements est remplacée par la v2 et sera retirée le 30 juin 2027.
export function deprecated(req, res, next) {
  res.set('Deprecation', '@1796947200');
  res.set('Sunset', 'Wed, 30 Jun 2027 00:00:00 GMT');
  res.append('Link', '</v2/events>; rel="successor-version"');
  console.log(`[v1] ${req.method} ${req.originalUrl} (${req.get('User-Agent') ?? 'client inconnu'})`);
  next();
}
