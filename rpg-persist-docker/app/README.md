# Endless RPG — Auth + Persistance (Docker)

Ce projet transforme ton prototype "Endless RPG-lite" en une app avec :
- **Connexion / Inscription** (JWT)
- **Sauvegarde automatique** de la progression (toutes les ~7s et à la fermeture)
- **Restauration** instantanée après connexion
- **SQLite** embarqué (pas besoin d'un conteneur de base séparé)

## Lancer

```bash
cd app
docker compose up --build
```

Puis ouvre: http://localhost:8080

Crée un compte ou connecte-toi, puis joue : ta progression est enregistrée.

## Détails techniques

- **Backend**: Node.js + Express + better-sqlite3
- **DB**: SQLite persistant (volume Docker `rpg_data`)
- **Auth**: JWT (stocké dans localStorage pour la démo)
- **API**:
  - `POST /api/auth/register` { email, password }
  - `POST /api/auth/login` { email, password }
  - `GET  /api/auth/me`
  - `GET  /api/game/load`
  - `POST /api/game/save` { state }

Le front (`public/index.html`) est ton jeu d'origine avec un **overlay de connexion** et un script `client.js` qui gère l'auth + la persistance.

## Où sont les données ?
Dans le volume Docker `rpg_data`, fichier `/app/data/game.sqlite` dans le conteneur.

## Variables d'environnement
- `JWT_SECRET` : change la valeur par défaut pour la prod.

## Personnalisation
- Tu peux affiner ce qui est sauvegardé dans `public/client.js` (fonctions `serializeState` et `applyState`).

Bon jeu !
