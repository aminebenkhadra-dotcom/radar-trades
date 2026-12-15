# Radar Spot

Appli Android séparée (com.amine.radarspot), demandée le 15/12/2026 : une appli dédiée au portefeuille spot, qui reprend le travail de Radar
sans rien de ce qui touche aux futures.

- **Portefeuille** : tout Radar Portefeuille (mémo 6) : accueil avec la valeur et le break-even, portefeuille, fiche crypto, achats, ventes,
  plan de sortie (alertes du mémo 5 toutes les 30 minutes), historique, apports en MAD, export Excel, sauvegarde. « Restaurer » accepte une
  sauvegarde de Radar Portefeuille telle quelle.
- **Marché et outils** (repris de Radar Trades, version spot) : Tendance (sur les 40 paires spot les plus échangées, sans funding ni côté
  long ou short), Cycle (phases, saison des altcoins sur les paires spot, rappel du plan de sortie), Actus (titres à impact et ceux sur tes
  cryptos ; trading à levier écarté), Fondamental (note sur 100, avec ton prix de revient), Earn (taux publics d'OKX et DefiLlama),
  Simulateur de prix moyen, Portefeuille vs BTC.
- **Retiré** : scanner et Levels, trades proposés, Mes trades, Après sortie, Résultats, Temporalité, Analyser (setups futures), heatmaps de
  liquidations, profil de risque et levier, clés API. Aucune adresse de l'API Futures, ni dans la page ni dans le code Android.
- Données publiques seulement (Binance Spot sans clé, CoinGecko, DefiLlama, OKX, flux d'actualités, peur et avidité, taux USD/MAD), jamais
  d'ordre, aucune connexion à un compte.
- `node tools/spot/build.js` construit la page (et refuse toute trace de futures) ; `node tests/spot/run.js` la teste (16 tests).
