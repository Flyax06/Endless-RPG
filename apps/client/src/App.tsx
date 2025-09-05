import React, { useState } from 'react'
import Game from './Game'
import AuthModal from './components/AuthModal'
import Leaderboard from './components/Leaderboard'
import { useAuth } from './hooks/useAuth'

export default function App(){
  const [showAuthModal, setShowAuthModal] = useState(false)
  const [showLeaderboard, setShowLeaderboard] = useState(false)
  const { user, isLoading, error, login, register, logout, clearError, isAuthenticated } = useAuth()

  // Si pas authentifié, montrer le modal au démarrage
  React.useEffect(() => {
    if (!isAuthenticated) {
      setShowAuthModal(true)
    }
  }, [isAuthenticated])

  const handleLogin = async (email: string, password: string) => {
    try {
      await login(email, password)
      setShowAuthModal(false)
    } catch (err) {
      // L'erreur est déjà gérée dans le hook
    }
  }

  const handleRegister = async (email: string, password: string, name?: string) => {
    try {
      await register(email, password, name)
      setShowAuthModal(false)
    } catch (err) {
      // L'erreur est déjà gérée dans le hook
    }
  }

  const handleLogout = () => {
    logout()
    setShowAuthModal(true)
  }

  return (
    <>
      <header>
        <h1>🎮 Endless RPG — Avec Comptes</h1>
        <div className="controls">
          <span><kbd>Espace</kbd> Pause/Play</span> •
          <span><kbd>F</kbd> x2 Vitesse</span> •
          <span><kbd>R</kbd> Reset</span>
        </div>
        
        {isAuthenticated && (
          <div className="auth-controls">
            <button 
              className="logout-btn" 
              onClick={() => setShowLeaderboard(true)}
              style={{ marginRight: '8px' }}
            >
              🏆 Classement
            </button>
            <div className="user-info">
              👤 {user?.name || user?.email}
            </div>
            <button className="logout-btn" onClick={handleLogout}>
              Déconnexion
            </button>
          </div>
        )}
      </header>

      {isAuthenticated ? (
        <Game />
      ) : (
        <div className="wrap">
          <div className="stage" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#9ca3af' }}>
            <div style={{ textAlign: 'center' }}>
              <h2>🎮 Bienvenue dans Endless RPG</h2>
              <p>Connectez-vous pour commencer votre aventure !</p>
              <button 
                className="submit-btn" 
                onClick={() => setShowAuthModal(true)}
                style={{ marginTop: '20px' }}
              >
                Se connecter / S'inscrire
              </button>
            </div>
          </div>
        </div>
      )}

      <AuthModal
        isOpen={showAuthModal}
        onClose={() => !isAuthenticated ? null : setShowAuthModal(false)} // Ne pas fermer si pas connecté
        onLogin={handleLogin}
        onRegister={handleRegister}
        isLoading={isLoading}
        error={error}
      />

      <Leaderboard
        isOpen={showLeaderboard}
        onClose={() => setShowLeaderboard(false)}
      />
    </>
  )
}
