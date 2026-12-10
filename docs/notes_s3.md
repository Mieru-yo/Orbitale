# Notes S3 : CRUD en couches et validation

## Étape 4 : supprimer un événement

```
curl.exe -s -i -X DELETE http://localhost:3000/v1/events/aaa5f6b4-75a9-490e-ad08-8993ae723c77
```

```
HTTP/1.1 409 Conflict
Content-Type: application/problem+json; charset=utf-8

{"type":"https://api.orbitale.test/problems/conflict","title":"Conflit","status":409,"detail":"Des billets ont déjà été vendus pour cet événement","instance":"/v1/events/aaa5f6b4-75a9-490e-ad08-8993ae723c77"}
```

**Que doit-il se passer si des billets ont été vendus ? Quel code de statut choisir, et pourquoi ?**

Si des billets ont été vendus, la suppression est refusée et l'événement reste en base, sinon les acheteurs auraient des billets pour un événement qui n'existe plus.

Le code choisi est 409 Conflict, parce que la requête est correcte mais qu'elle est en conflit avec l'état actuel de l'événement.

Le code 422 ne convient pas, car il n'y a aucune donnée invalide à corriger dans la requête.

Pour arrêter la vente, l'organisateur peut passer l'événement au statut `cancelled` avec un PATCH.
