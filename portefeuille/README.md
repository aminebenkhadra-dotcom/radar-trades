# Radar Portefeuille

Appli Android séparée (com.amine.radarportefeuille), construite d'après le mémo 6 du 06/12/2026, pour suivre le portefeuille spot à la place du fichier Excel « Dashboard Portefeuille CRPT ».

- Aucun trading : prix publics Binance (sans clé), jamais d'ordre, aucune connexion à un compte.
- Données de départ : les 150 lignes du fichier (tools/portefeuille/lignes.csv) et l'historique du 02/12 et du 03/12 (suivi.csv).
- Écrans : Accueil, Portefeuille, fiche crypto, Ajouter un achat, Ajouter une vente, Plan de sortie, Historique, Apports (MAD), Réglages (export Excel, sauvegarde, restauration).
- Alertes du plan de sortie (mémo 5) toutes les 30 minutes, valeur du jour notée une fois par jour.
- `node tools/portefeuille/build.js` construit la page ; `node tests/portefeuille/run.js` la teste (8 tests).
- Radar Trades n'est pas modifié.
