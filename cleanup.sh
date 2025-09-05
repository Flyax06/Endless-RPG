#!/bin/bash

# 🧹 ENDLESS RPG - Script de nettoyage
# Supprime les fichiers obsolètes

set -e

echo "🧹 ENDLESS RPG - Nettoyage des fichiers obsolètes"
echo "================================================="

# Couleurs
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m'

log_info() {
    echo -e "${YELLOW}ℹ️  $1${NC}"
}

log_success() {
    echo -e "${GREEN}✅ $1${NC}"
}

log_error() {
    echo -e "${RED}❌ $1${NC}"
}

# Liste des fichiers/dossiers à supprimer
FILES_TO_DELETE=(
    "apps/client/src/Game.tsx.backup"
    "apps/server/src/auth.ts"
    "apps/server/src/game.ts"
    "apps/server/src/index.ts"
    "apps/server/src/simple-server.ts"
    "apps/server/prisma"
    "rpg-persist-docker"
    "test-api.sh"
    "TEST-GUIDE.md"
    "start-auth-game.sh"
    "start-game.sh"
)

echo "Fichiers/dossiers qui seront supprimés :"
echo "========================================"
for file in "${FILES_TO_DELETE[@]}"; do
    if [ -e "$file" ]; then
        echo "  ❌ $file"
    else
        echo "  ⚪ $file (déjà supprimé)"
    fi
done

echo ""
read -p "Voulez-vous continuer ? (y/N): " -n 1 -r
echo ""

if [[ ! $REPLY =~ ^[Yy]$ ]]; then
    echo "Annulé."
    exit 0
fi

echo ""
log_info "Suppression en cours..."

# Supprimer les fichiers
for file in "${FILES_TO_DELETE[@]}"; do
    if [ -e "$file" ]; then
        if [ -d "$file" ]; then
            rm -rf "$file"
            log_success "Dossier supprimé: $file"
        else
            rm -f "$file"
            log_success "Fichier supprimé: $file"
        fi
    fi
done

echo ""
log_success "Nettoyage terminé !"
echo ""
echo "📁 Structure finale :"
echo "===================="
echo "Endless-RPG/"
echo "├── apps/"
echo "│   ├── client/          # Application React"
echo "│   └── server/          # Serveur Express"
echo "│       ├── src/"
echo "│       │   └── minimal-auth.js"
echo "│       └── data/        # Données JSON"
echo "├── start.sh            # Script de démarrage"
echo "├── cleanup.sh          # Script de nettoyage"
echo "└── README.md           # Documentation"
echo ""
echo "🚀 Utilisez './start.sh' pour lancer l'application !"
