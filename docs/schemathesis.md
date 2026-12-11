# Schemathesis

```
pip install schemathesis
st run openapi.yaml --url http://localhost:3000 --max-examples 50
```

Au premier lancement : 10 échecs sur 1166 requêtes, aucune erreur 500. Maintenant : 0 échec.

## Corrigé

| Échec | Analyse | Décision |
|---|---|---|
| Une salle de plus de 120 caractères est acceptée quand elle finit par des espaces | L'API retirait les espaces avant de vérifier la longueur | API corrigée, avec un test |
| Un nom trop court une fois les espaces retirés est refusé, alors que le contrat l'accepte | Le contrat ne disait pas que les espaces ne comptent pas dans la longueur minimale | Contrat v2 corrigé (`pattern`) |

En passant à PostgreSQL, d'autres requêtes donnaient une erreur 500. Elles ont été trouvées à la main, et chacune a son test dans `api/test/api.test.js` :

- un caractère nul dans un texte ou dans une URL ;
- une URL mal encodée (`/v2/events/%zz`) ;
- la suppression d'un événement pendant une vente ;
- un corps compressé ou encodé dans un format inconnu.

## Faux positifs

Ces vérifications sont désactivées dans `schemathesis.toml`, seulement sur les opérations concernées.

| Échec | Analyse | Vérification désactivée |
|---|---|---|
| Un curseur inventé est refusé en 422 | Un curseur doit venir du serveur, le contrat ne peut pas l'exprimer | `positive_data_acceptance` sur les deux listes |
| Un `If-Match` inventé est refusé en 412 | Même raison, l'ETag doit venir d'une lecture | `positive_data_acceptance` sur les deux PATCH |
| Un `If-Match` absent donne 428 | L'outil attend 400 ou 422, mais 428 est le code prévu par la RFC 6585 | `missing_required_header` sur les deux PATCH |
| Un `eventId` inventé est refusé en 422 | L'événement doit exister et être en vente | `positive_data_acceptance` sur `POST /v1/orders` |
| Un événement créé en v1 est introuvable | L'outil l'avait supprimé juste avant avec la v2 : c'est le même événement | `ensure_resource_availability` sur les événements |
| Un titre v1 trop court sans ses espaces, ou avec un caractère nul est refusé en 422 | L'ajouter au contrat v1 serait une rupture d'après oasdiff | `positive_data_acceptance` sur `POST /v1/events` |

## Pas encore codé

`GET /v1/orders`, les deux opérations de scans et les deux opérations d'utilisateurs sont dans le contrat mais pas dans l'API. Elles sont exclues en attendant les séances sur les comptes et les droits.

L'en-tête `Allow` de `/v1/orders` ne contient donc pas encore GET, et `allow_header_conformance` est désactivée sur ce chemin.
