# 🎮 ENDLESS RPG

Un jeu de rôle infini avec système de progression, équipement et authentification.

## 🚀 Démarrage rapide

### Prérequis
- Node.js 16+ 
- npm

### Lancement de l'application

```bash
# Cloner le projet
git clone <votre-repo>
cd Endless-RPG

# Lancer l'application complète
./start.sh
```

L'application sera accessible sur :
- **Client React** : http://localhost:3002
- **Serveur API** : http://localhost:3004

## 🎯 Fonctionnalités

### ✅ Système de jeu
- Combat en temps réel contre des monstres
- Système de vagues progressives
- Progression de niveau et points de compétences
- Système de loot avec équipement rare
- Écran de game over avec statistiques

### ✅ Authentification
- Inscription/Connexion utilisateur
- Sauvegarde automatique de la progression
- Système de leaderboard

### ✅ Interface
- Interface d'équipement en temps réel
- Boutons de compétences cliquables
- Affichage des statistiques du héros
- Historique des loots

## 🎮 Contrôles

| Touche | Action |
|--------|--------|
| `ESPACE` | Pause/Reprendre le jeu |
| `R` | Reset du jeu |
| `F` | Vitesse x2 |
| `D` | Mode debug |
| `Clic` | Utiliser les boutons de compétences |

## 🏗️ Architecture

```
Endless-RPG/
├── apps/
│   ├── client/              # Application React + TypeScript
│   │   ├── src/
│   │   │   ├── Game.tsx     # Logique de jeu principale
│   │   │   ├── components/  # Composants React
│   │   │   └── hooks/       # Hooks personnalisés
│   │   └── package.json
│   └── server/              # Serveur Express.js
│       ├── src/
│       │   └── minimal-auth.js  # API d'authentification
│       └── data/            # Stockage JSON
├── start.sh                 # Script de démarrage
└── README.md
```

## 🔧 Développement

### Structure du projet
- **Frontend** : React + TypeScript + Vite
- **Backend** : Express.js + JSON files
- **Authentification** : JWT + bcryptjs
- **Rendu** : Canvas API pour le jeu

### Scripts disponibles

```bash
# Nettoyer les fichiers obsolètes
./cleanup.sh

# Démarrer l'application
./start.sh

# Démarrer manuellement le client
cd apps/client && npm run dev

# Démarrer manuellement le serveur
cd apps/server && node src/minimal-auth.js
```

## 📊 API Endpoints

| Endpoint | Méthode | Description |
|----------|---------|-------------|
| `/api/register` | POST | Inscription utilisateur |
| `/api/login` | POST | Connexion utilisateur |
| `/api/profile` | GET | Profil utilisateur |
| `/api/save-progress` | POST | Sauvegarder progression |
| `/api/load-character` | GET | Charger personnage |
| `/api/leaderboard` | GET | Classement |
| `/api/admin/reset-all-users` | POST | Reset BDD (dev) |

## 🎨 Système d'équipement

### Types d'équipement
- **Armes** : DPS variable selon la rareté
- **Casque** : Bonus d'attaque
- **Plastron** : Bonus de points de vie
- **Jambières** : Bonus de défense
- **Bottes** : Bonus de vitesse

### Raretés
- **Commun** (58%) : Stats de base
- **Rare** (24%) : Stats +15%
- **Épique** (12%) : Stats +30%
- **Légendaire** (5%) : Stats +55% + effets spéciaux
- **Mythique** (1%) : Stats +100% + effets spéciaux

## 🏆 Système de progression

### Compétences
- **ATT** : +2 attaque par point
- **DEF** : +2 défense par point  
- **PV** : +5 points de vie par point
- **VIT** : +1% vitesse d'attaque par point

### Niveaux
- Gain d'XP en tuant des monstres
- Points de compétences automatiques
- Bonus de stats par niveau

## 🐛 Debug

Le mode debug (touche `D`) affiche :
- Informations de performance
- État des objets de jeu
- Logs détaillés

## 📝 Notes de développement

- Le jeu utilise des `useRef` pour éviter les re-renders fréquents
- La sauvegarde se fait automatiquement après chaque vague
- Le système de game over fonctionne pour toutes les morts
- L'interface d'équipement se met à jour en temps réel

## 🚀 Déploiement

Pour déployer en production :
1. Build du client : `cd apps/client && npm run build`
2. Serveur : `cd apps/server && node src/minimal-auth.js`
3. Configurer les variables d'environnement
4. Utiliser un serveur web pour servir les fichiers statiques

---

**Bon jeu ! 🎮**