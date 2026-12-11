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

Avec la condition du cours (`starts_at > ? OR ...`), le curseur prenait 5 ms, car SQLite utilise mal l'index avec un `OR`. Elle est remplacée par `(starts_at, id) > (?, ?)`, qui donne le même résultat.

## Bonus : qui utilise encore la v1

**Comment savoir quand éteindre la v1 ?**

```
curl.exe "http://localhost:3000/v1/events?limit=2"
```

```
[v1] GET /v1/events?limit=2 (curl/8.16.0)
```

Chaque appel à la v1 s'affiche dans la console du serveur avec son `User-Agent`. Quand il n'y en a plus, la v1 peut être éteinte.

La liste v1 renvoie maintenant 20 événements par défaut au lieu de 100, donc un ancien client qui ne suit pas `page.nextCursor` ne voit que la première page.
