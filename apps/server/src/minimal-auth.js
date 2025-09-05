const express = require('express');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const fs = require('fs');
const path = require('path');

const app = express();
app.use(cors());
app.use(express.json());

// Base de données JSON simple pour les tests
const dbPath = path.join(__dirname, '../data/users.json');
const charactersPath = path.join(__dirname, '../data/characters.json');

// Créer les dossiers si nécessaires
const dataDir = path.dirname(dbPath);
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

// Initialiser les fichiers JSON
if (!fs.existsSync(dbPath)) {
  fs.writeFileSync(dbPath, '{}');
}
if (!fs.existsSync(charactersPath)) {
  fs.writeFileSync(charactersPath, '{}');
}

function loadUsers() {
  return JSON.parse(fs.readFileSync(dbPath, 'utf8'));
}

function saveUsers(users) {
  fs.writeFileSync(dbPath, JSON.stringify(users, null, 2));
}

function loadCharacters() {
  return JSON.parse(fs.readFileSync(charactersPath, 'utf8'));
}

function saveCharacters(characters) {
  fs.writeFileSync(charactersPath, JSON.stringify(characters, null, 2));
}

// JWT Simple
function signToken(userId, email) {
  const payload = { userId, email, exp: Date.now() + 7*24*60*60*1000 };
  return Buffer.from(JSON.stringify(payload)).toString('base64');
}

function verifyToken(token) {
  try {
    const payload = JSON.parse(Buffer.from(token, 'base64').toString());
    if (payload.exp < Date.now()) return null;
    return { userId: payload.userId, email: payload.email };
  } catch {
    return null;
  }
}

// Middleware d'authentification
function authenticate(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Non authentifié' });
  }
  
  const token = authHeader.substring(7);
  const user = verifyToken(token);
  if (!user) {
    return res.status(401).json({ error: 'Token invalide' });
  }
  
  req.user = user;
  next();
}

// Routes d'authentification
app.post('/api/auth/register', async (req, res) => {
  try {
    const { email, password, name } = req.body;
    
    if (!email || !password) {
      return res.status(400).json({ error: 'Email et mot de passe requis' });
    }

    const users = loadUsers();
    
    if (users[email.toLowerCase()]) {
      return res.status(409).json({ error: 'Email déjà utilisé' });
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    const userId = 'user_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9);

    users[email.toLowerCase()] = {
      id: userId,
      email: email.toLowerCase(),
      password: hashedPassword,
      name: name || null,
      createdAt: new Date().toISOString()
    };

    saveUsers(users);

    // Créer le personnage par défaut
    const characters = loadCharacters();
    characters[userId] = {
      userId,
      level: 1,
      xp: 0,
      xpNext: 10,
      baseHP: 50,
      baseAtt: 0,
      baseDef: 0,
      baseVit: 0,
      skillPoints: 0,
      currentHP: 50,
      currentWave: 1,
      equipment: null,
      totalKills: 0,
      highestWave: 1,
      gamesPlayed: 0,
      createdAt: new Date().toISOString()
    };
    saveCharacters(characters);

    const token = signToken(userId, email.toLowerCase());

    res.json({
      token,
      user: {
        id: userId,
        email: email.toLowerCase(),
        name: name || null
      }
    });

  } catch (error) {
    console.error('Erreur register:', error);
    res.status(500).json({ error: 'Erreur serveur' });
  }
});

app.post('/api/auth/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    
    if (!email || !password) {
      return res.status(400).json({ error: 'Email et mot de passe requis' });
    }

    const users = loadUsers();
    const user = users[email.toLowerCase()];

    if (!user || !await bcrypt.compare(password, user.password)) {
      return res.status(401).json({ error: 'Identifiants incorrects' });
    }

    const token = signToken(user.id, user.email);

    res.json({
      token,
      user: {
        id: user.id,
        email: user.email,
        name: user.name
      }
    });

  } catch (error) {
    console.error('Erreur login:', error);
    res.status(500).json({ error: 'Erreur serveur' });
  }
});

// Routes de jeu
app.get('/api/game/character', authenticate, (req, res) => {
  const characters = loadCharacters();
  const character = characters[req.user.userId];
  res.json({ character });
});

app.post('/api/game/character/save', authenticate, (req, res) => {
  try {
    const characters = loadCharacters();
    const characterData = req.body;
    
    characters[req.user.userId] = {
      ...characters[req.user.userId],
      ...characterData,
      updatedAt: new Date().toISOString()
    };
    
    saveCharacters(characters);
    res.json({ character: characters[req.user.userId] });
  } catch (error) {
    console.error('Erreur save character:', error);
    res.status(500).json({ error: 'Erreur de sauvegarde' });
  }
});

// Routes de progression de jeu
app.post('/api/game/progress', authenticate, (req, res) => {
  try {
    const { maxWave, kills, character } = req.body;
    const characters = loadCharacters();
    const userId = req.user.userId;
    
    // Mettre à jour le personnage avec la progression
    if (characters[userId]) {
      characters[userId] = {
        ...characters[userId],
        ...character,
        totalKills: (characters[userId].totalKills || 0) + (kills || 0),
        highestWave: Math.max(characters[userId].highestWave || 1, maxWave || 1),
        updatedAt: new Date().toISOString()
      };
    }
    
    saveCharacters(characters);
    
    // Simuler un ID de run pour compatibilité
    const runId = 'run_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9);
    
    res.json({ 
      runId,
      character: characters[userId]
    });
  } catch (error) {
    console.error('Erreur progress:', error);
    res.status(500).json({ error: 'Erreur de sauvegarde progression' });
  }
});

app.post('/api/game/end', authenticate, (req, res) => {
  try {
    const characters = loadCharacters();
    const userId = req.user.userId;
    
    if (characters[userId]) {
      characters[userId].gamesPlayed = (characters[userId].gamesPlayed || 0) + 1;
      characters[userId].updatedAt = new Date().toISOString();
      saveCharacters(characters);
    }
    
    res.json({ ok: true });
  } catch (error) {
    console.error('Erreur end game:', error);
    res.status(500).json({ error: 'Erreur fin de partie' });
  }
});

app.get('/api/game/leaderboard', (req, res) => {
  try {
    const characters = loadCharacters();
    const users = loadUsers();
    
    const leaderboard = Object.values(characters)
      .map(char => ({
        level: char.level,
        highestWave: char.highestWave,
        totalKills: char.totalKills,
        gamesPlayed: char.gamesPlayed,
        user: {
          name: users[Object.keys(users).find(email => users[email].id === char.userId)]?.name || 'Joueur Anonyme'
        }
      }))
      .sort((a, b) => {
        if (b.highestWave !== a.highestWave) return b.highestWave - a.highestWave;
        return b.totalKills - a.totalKills;
      })
      .slice(0, 50);
    
    res.json({ leaderboard });
  } catch (error) {
    console.error('Erreur leaderboard:', error);
    res.status(500).json({ error: 'Erreur leaderboard' });
  }
});

// Route de santé
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// Reset tous les utilisateurs (pour le développement)
app.post('/api/admin/reset-all-users', (req, res) => {
  try {
    // Reset users.json
    fs.writeFileSync(dbPath, '{}');
    
    // Reset characters.json
    fs.writeFileSync(charactersPath, '{}');
    
    console.log('🔄 RESET: Tous les utilisateurs et personnages ont été supprimés');
    res.json({ 
      success: true, 
      message: 'Tous les utilisateurs et personnages ont été réinitialisés',
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    console.error('❌ Erreur lors du reset:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

const PORT = 3004;
app.listen(PORT, '0.0.0.0', () => {
  console.log(`🚀 Serveur RPG d'authentification en écoute sur http://localhost:${PORT}`);
});
