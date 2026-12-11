# Notes S6 : tests et intégration continue

## Bonus : couverture

**Quelles branches des services ne sont jamais exécutées ?**

```
cd api
node --test --experimental-test-coverage "test/**/*.test.js"
```

```
services
 events.js      |  95.56 |    66.67 |  100.00 | 111-113 118-120
 idempotency.js |  91.67 |    70.00 |  100.00 | 34-37
 orders.js      |  94.12 |    82.61 |   83.33 | 75-77 97-99
```

Les branches jamais exécutées sont :

- la capacité réduite sous le nombre de billets vendus ;
- la clé d'idempotence libérée quand la commande échoue ;
- la lecture d'une commande ou d'un billet inconnu.

## Bonus : liens OpenAPI

Le contrat contient des `links` de `POST /v1/events`, `POST /v2/events` et `POST /v1/orders` vers les opérations suivantes. Schemathesis peut donc créer un événement, le commander, puis annuler la commande avec de vrais identifiants.
