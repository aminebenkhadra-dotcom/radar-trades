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
- `node tools/spot/build.js` construit la page (et refuse toute trace de futures) ; `node tests/spot/run.js` la teste (25 tests).

## Fichier Excel et Balance cash (16/12/2026)
- `spot/excel.js` lit le fichier « Dashboard Portefeuille CRPT » (feuilles Composition Portefeuille, Suivi du portefeuille, Balance cash Krypton, Ordres en attente). Le fichier remplace les lignes ; les états du plan de sortie sont gardés.
- Fichier lié (Réglages › Lier mon fichier Excel, permission Android persistante) : relu à chaque ouverture et à chaque contrôle en arrière-plan, importé seulement s'il a changé. « Ouvrir avec Radar Spot » importe aussi un fichier.
- Au premier lancement, l'appli part de `tools/spot/fichier.json` (le fichier du 16/12 : lignes, rôles, historique ; pas le cash ni les ordres, ce dépôt étant public).
- Écran Balance cash (répartition du comité, BTC d'abord) et, dans chaque fiche crypto, valeur et gain réels par ligne avec les sorties à break-even ligne par ligne.

## Outils du comité (18/12/2026, `spot/comite.js`)
Section « Comité » de l'accueil, contrôles toutes les 30 minutes avec le plan de sortie (notifications) :
- **Paliers du comité** : ordres et alertes BTC / ETH du comité du 17/12 (BTC 0,01 à 43 000 / 40 800 / 38 500 $, alertes 36 000 / 34 000 / 30 000 $ ;
  ETH 0,2 à 1 370 / 1 260 $, alertes 1 160 / 1 020 / 900 $) et l'alerte TAO à 209 $ ; distance au prix, notification au toucher (mèche comprise), ajout, suppression, réarmement.
- **Break-even** : PORTAL, SEI, CELO, ARB, ALT suivis au départ (modifiable) ; notification quand le prix revient au prix moyen, une fois, réarmée sous −3 %.
  L'objectif de break-even compte 11 100 $ de pertes passées (9 700 $ + 1 400 $ perdus sur une crypto NFT délistée).
- **Achats du mois** : chaque achat daté du mois, gain ou perte au prix du jour, regroupé par crypto.
- **Concentration** : part de chaque crypto dans la valeur ; notification au-delà du plafond (25 %, modifiable).
- **Préparer la séance** : résumé du prochain comité (01/01/2027) : valeur, gagnants et perdants, achats du mois, concentration, paliers, break-even, décisions en suspens ; à copier ou enregistrer en .txt.
