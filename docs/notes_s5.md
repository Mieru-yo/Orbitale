# Notes S5 : pagination et versions

## Bonus : offset ou curseur

**Combien de temps prend une page lointaine, avec 50 000 événements ?**

```
cd api
node bench/pagination.mjs
```

```
avec index : offset 2.32 ms, curseur 0.10 ms
sans index : offset 91.42 ms, curseur 6.84 ms
```

Avec l'index, le curseur va directement à la bonne ligne, alors que l'offset doit parcourir les 45 000 lignes précédentes.

La condition `starts_at > ? OR (starts_at = ? AND id > ?)` prenait 5 ms même avec l'index, car SQLite ne pouvait pas s'en servir. Elle est remplacée par `(starts_at, id) > (?, ?)`, qui donne le même résultat.

## Bonus : qui utilise encore la v1

**Comment savoir quand éteindre la v1 ?**

```
[v1] GET /v1/events?limit=2 (curl/8.15.0)
```

Chaque appel à la v1 est écrit dans le journal avec son `User-Agent`. La v1 pourra être retirée quand ces lignes auront disparu.

## Limite connue

La liste v1 renvoie maintenant 20 événements par défaut, contre 100 avant. oasdiff ne le signale pas, mais un ancien client qui ne suit pas `page.nextCursor` ne voit que la première page.
