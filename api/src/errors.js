// Erreurs au format RFC 9457 « Problem Details for HTTP APIs » (S1, S3).

export const PROBLEM_BASE = 'https://api.orbitale.test/problems/';

export class Problem extends Error {
  constructor(status, slug, title, detail, extra = {}) {
    super(detail ?? title);
    this.status = status;
    this.type = PROBLEM_BASE + slug;
    this.title = title;
    this.detail = detail;
    this.extra = extra;
    this.headers = {};
  }

  withHeader(name, value) {
    this.headers[name] = value;
    return this;
  }
}

export const notFound = (what) => new Problem(404, 'not-found', 'Ressource introuvable', `${what} introuvable`);
export const conflict = (detail) => new Problem(409, 'conflict', 'Conflit', detail);
export const preconditionRequired = () =>
  new Problem(428, 'precondition-required', 'Précondition requise', "Envoie l'ETag de l'événement dans l'en-tête If-Match");
export const preconditionFailed = (etag) =>
  new Problem(
    412,
    'precondition-failed',
    'Version périmée',
    "L'événement a été modifié depuis ta lecture, relis-le avant de réessayer",
  ).withHeader('ETag', etag);
export const methodNotAllowed = (method, allowed) =>
  new Problem(405, 'method-not-allowed', 'Méthode non prévue', `${method} n'est pas prévue ici`).withHeader('Allow', allowed);
export const notAcceptable = () =>
  new Problem(406, 'not-acceptable', 'Format non disponible', 'Un événement existe en application/json ou en application/xml');
export const invalidIdempotencyKey = () =>
  new Problem(
    400,
    'invalid-idempotency-key',
    "Clé d'idempotence invalide",
    'Idempotency-Key doit contenir 8 à 64 lettres, chiffres, tirets ou tirets bas',
  );
export const idempotencyKeyReused = () =>
  new Problem(422, 'idempotency-key-reused', "Clé d'idempotence déjà utilisée", 'Cette clé a déjà servi pour une autre commande', {
    errors: [{ field: 'Idempotency-Key', message: 'Clé déjà utilisée avec un autre corps' }],
  });
export const requestInProgress = () =>
  new Problem(409, 'request-in-progress', 'Requête en cours', "La première requête avec cette clé n'est pas terminée, réessaie plus tard");
export const invalidField = (field, message) =>
  new Problem(422, 'validation', 'Requête invalide', 'Le corps de la requête ne respecte pas le contrat', {
    errors: [{ field, message }],
  });

export function sendProblem(res, req, problem) {
  for (const [k, v] of Object.entries(problem.headers ?? {})) res.set(k, v);
  res
    .status(problem.status)
    .type('application/problem+json')
    .json({
      type: problem.type,
      title: problem.title,
      status: problem.status,
      ...(problem.detail ? { detail: problem.detail } : {}),
      instance: req.originalUrl,
      ...problem.extra,
    });
}

// Middleware Express de gestion centralisée des erreurs : aucune route ne formate ses erreurs elle-même.
// eslint-disable-next-line no-unused-vars
export function problemHandler(err, req, res, next) {
  if (err instanceof Problem) return sendProblem(res, req, err);

  if (err instanceof URIError) {
    return sendProblem(res, req, new Problem(400, 'malformed-url', 'URL mal formée', "L'URL contient un caractère mal encodé"));
  }
  if (err.status === 400) {
    return sendProblem(res, req, new Problem(400, 'malformed-json', 'JSON mal formé', 'Le corps de la requête n\'est pas un JSON valide'));
  }
  if (err.status === 415) {
    return sendProblem(res, req, new Problem(415, 'unsupported-media-type', 'Type de contenu non supporté', 'Envoie le corps en UTF-8, sans compression inconnue'));
  }
  if (err.type === 'entity.too.large') {
    return sendProblem(res, req, new Problem(413, 'payload-too-large', 'Corps trop volumineux', 'Le corps de la requête dépasse 100 ko'));
  }

  // Erreur inattendue : on journalise côté serveur, on ne divulgue rien au client (S12).
  console.error(`[${req.method} ${req.originalUrl}]`, err);
  return sendProblem(res, req, new Problem(500, 'internal', 'Erreur interne', 'Une erreur inattendue est survenue'));
}
