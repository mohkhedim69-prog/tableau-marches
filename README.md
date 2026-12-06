# Tableau des marchés

Page d'information sur les marchés (indices, actions, cryptos, matières premières, taux, devises, skins CS2) avec les gros titres de l'actualité économique.
Relevé automatique toutes les 5 minutes par GitHub Actions, publié sur GitHub Pages.

**Ceci n'est pas un conseil en investissement.** Données publiques gratuites (Yahoo Finance, CoinGecko, Skinport, flux RSS de médias), souvent différées.

- `build.mjs` : fait le relevé et écrit `index.html` et `data.json` (`node build.mjs`).
- `template.html` : la page.
- `resize.ps1` : réduit les images des articles en vignettes (Windows).
