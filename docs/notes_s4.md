# Notes S4 : robustesse HTTP

## Bonus : deux requêtes avec la même clé en même temps

**Deux requêtes avec la même clé arrivent en même temps : que se passe-t-il ?**

Une seule commande est créée, car la clé est enregistrée dans `idempotency_keys` avant de créer la commande, et la clé primaire empêche de l'enregistrer deux fois.

La seconde requête reçoit 409 tant que la première n'est pas terminée. Une fois la première terminée, la seconde reçoit la réponse mémorisée avec `Idempotent-Replayed: true`.

Si la première échoue, la clé est supprimée et le client peut réessayer avec la même clé.
