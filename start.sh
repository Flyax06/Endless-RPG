#!/bin/bash

# 🎮 ENDLESS RPG - Script de démarrage unifié
# Lance le client React et le serveur Express

set -e  # Arrêter en cas d'erreur

echo "🎮 ENDLESS RPG - Démarrage..."
echo "================================"

# Couleurs pour les logs
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Fonction pour afficher les logs colorés
log_info() {
    echo -e "${BLUE}ℹ️  $1${NC}"
}

log_success() {
    echo -e "${GREEN}✅ $1${NC}"
}

log_warning() {
    echo -e "${YELLOW}⚠️  $1${NC}"
}

log_error() {
    echo -e "${RED}❌ $1${NC}"
}

# Vérifier que Node.js est installé
if ! command -v node &> /dev/null; then
    log_error "Node.js n'est pas installé. Veuillez l'installer d'abord."
    exit 1
fi

# Vérifier la version de Node.js
NODE_VERSION=$(node --version | cut -d'v' -f2 | cut -d'.' -f1)
if [ "$NODE_VERSION" -lt 16 ]; then
    log_warning "Node.js version $NODE_VERSION détectée. Version 16+ recommandée."
fi

# Fonction de nettoyage
cleanup() {
    log_info "Arrêt des processus..."
    pkill -f "vite.*3002" 2>/dev/null || true
    pkill -f "node.*minimal-auth" 2>/dev/null || true
    log_success "Processus arrêtés"
    exit 0
}

# Capturer Ctrl+C pour nettoyer
trap cleanup SIGINT SIGTERM

# Vérifier les dossiers requis
if [ ! -d "apps/client" ]; then
    log_error "Dossier apps/client introuvable"
    exit 1
fi

if [ ! -d "apps/server" ]; then
    log_error "Dossier apps/server introuvable"
    exit 1
fi

# Installer les dépendances si nécessaire
log_info "Vérification des dépendances..."

if [ ! -d "apps/client/node_modules" ]; then
    log_info "Installation des dépendances client..."
    cd apps/client
    npm install
    cd ../..
    log_success "Dépendances client installées"
fi

if [ ! -d "apps/server/node_modules" ]; then
    log_info "Installation des dépendances serveur..."
    cd apps/server
    npm install express cors bcryptjs jsonwebtoken
    cd ../..
    log_success "Dépendances serveur installées"
fi

# Arrêter les processus existants
log_info "Arrêt des processus existants..."
pkill -f "vite.*3002" 2>/dev/null || true
pkill -f "node.*minimal-auth" 2>/dev/null || true
sleep 2

# Démarrer le serveur
log_info "Démarrage du serveur Express (port 3004)..."
cd apps/server
node src/minimal-auth.js &
SERVER_PID=$!
cd ../..

# Attendre que le serveur démarre
sleep 3

# Vérifier que le serveur fonctionne
if ! curl -s http://localhost:3004/api/health > /dev/null 2>&1; then
    log_warning "Le serveur ne répond pas sur le port 3004, mais on continue..."
fi

log_success "Serveur démarré (PID: $SERVER_PID)"

# Démarrer le client
log_info "Démarrage du client React (port 3002)..."
cd apps/client
npm run dev &
CLIENT_PID=$!
cd ../..

# Attendre que le client démarre
sleep 5

log_success "Client démarré (PID: $CLIENT_PID)"

echo ""
echo "🎉 ENDLESS RPG est maintenant en cours d'exécution !"
echo "=================================================="
echo ""
echo "🌐 Client React:  http://localhost:3002"
echo "🔧 Serveur API:   http://localhost:3004"
echo ""
echo "📋 Commandes utiles:"
echo "   • Ctrl+C pour arrêter l'application"
echo "   • R = Reset du jeu"
echo "   • F = Vitesse x2"
echo "   • D = Mode debug"
echo "   • ESPACE = Pause/Reprendre"
echo ""
echo "🎮 Bon jeu !"
echo ""

# Attendre que l'utilisateur arrête l'application
wait
