# Orbitale

[![CI](https://github.com/Mieru-yo/Orbitale/actions/workflows/ci.yml/badge.svg)](https://github.com/Mieru-yo/Orbitale/actions/workflows/ci.yml)

API de billetterie (concerts, spectacles) - projet du module Web services, M2 YNOV.

## Contrat

Le contrat de l'API est dans `openapi.yaml` (OpenAPI 3.1).

La version publiée avant l'arrivée de la v2 est gardée dans `openapi-v1.0.yaml`.

Vérifier le contrat :

```
npx --yes @stoplight/spectral-cli@6 lint openapi.yaml
```

Lancer le mock sur le port 4010 :

```
npx --yes @stoplight/prism-cli@5 mock openapi.yaml -p 4010
```

## API

L'API est dans `api/` (Node.js 22.5 ou plus, Express, SQLite ou PostgreSQL).

La démarrer sur le port 3000 :

```
cd api
npm install
npm run dev
```

Avec PostgreSQL, dans PowerShell (tables visibles dans Adminer sur http://localhost:8081, serveur `postgres`, identifiants `orbitale`) :

```
docker compose up -d
$env:DATABASE_URL = "postgres://orbitale:orbitale@localhost:5432/orbitale"
cd api
npm start
```

Si le port 5432 est déjà pris, lancer d'abord `$env:POSTGRES_PORT = 5434` et mettre 5434 dans `DATABASE_URL`.

`/v1/events` est dépréciée et sera retirée le 30 juin 2027. Elle est remplacée par `/v2/events`.

## Tests

Les tests d'intégration se lancent sans serveur :

```
cd api
npm test
```

Les autres ont besoin de l'API démarrée, à la racine du dépôt :

```
node verif/run-all.mjs s03 s04 s05
npx --yes newman run postman/orbitale.postman_collection.json --env-var baseUrl=http://localhost:3000
st run openapi.yaml --url http://localhost:3000 --max-examples 50
```

Tout est relancé à chaque push par `.github/workflows/ci.yml`.

Les requêtes de `docs/scenarios.http` se lancent dans l'ordre avec l'extension REST Client de VS Code.

## Docs

- `docs/notes_s1.md` : réponses du TP guidé S1
- `docs/ressources.md` : ressources, relations et endpoints
- `docs/notes_s3.md` : choix du code de statut pour la suppression
- `docs/scenarios.http` : scénarios de la S4 (ETag, If-Match, Idempotency-Key, annulation)
- `docs/notes_s4.md` : deux requêtes simultanées avec la même clé
- `docs/oasdiff.txt` : ruptures entre le contrat 1.0 et le contrat 2.0
- `docs/notes_s5.md` : mesures de la pagination et suivi de la v1
- `docs/schemathesis.md` : analyse des échecs de Schemathesis
- `docs/notes_s6.md` : couverture des tests
- `docs/mock.png` : tests du mock Prism
- `docs/swagger.png` : le contrat dans Swagger UI
