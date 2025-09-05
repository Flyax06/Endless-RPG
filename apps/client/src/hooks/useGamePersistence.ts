import { useCallback } from 'react'
import { useAuth } from './useAuth'

const API_BASE = 'http://localhost:3004'

interface CharacterData {
  level: number
  xp: number
  xpNext: number
  baseHP: number
  baseAtt: number
  baseDef: number
  baseVit: number
  skillPoints: number
  currentHP: number
  currentWave: number
  equipment?: any
}

interface ProgressData {
  maxWave: number
  kills: number
  character: CharacterData
}

export function useGamePersistence() {
  const { token, isAuthenticated } = useAuth()

  const saveProgress = useCallback(async (data: ProgressData) => {
    if (!isAuthenticated || !token) {
      console.log('💾 Sauvegarde ignorée - non authentifié')
      return null
    }

    try {
      const response = await fetch(`${API_BASE}/api/game/progress`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify(data)
      })

      if (!response.ok) {
        throw new Error(`Erreur sauvegarde: ${response.status}`)
      }

      const result = await response.json()
      console.log('✅ Progression sauvegardée:', { wave: data.maxWave, kills: data.kills })
      return result

    } catch (error) {
      console.error('❌ Erreur sauvegarde progression:', error)
      return null
    }
  }, [isAuthenticated, token])

  const loadCharacter = useCallback(async () => {
    if (!isAuthenticated || !token) {
      return null
    }

    try {
      const response = await fetch(`${API_BASE}/api/game/character`, {
        headers: {
          'Authorization': `Bearer ${token}`
        }
      })

      if (!response.ok) {
        throw new Error(`Erreur chargement: ${response.status}`)
      }

      const result = await response.json()
      console.log('📥 Personnage chargé:', result.character)
      return result.character

    } catch (error) {
      console.error('❌ Erreur chargement personnage:', error)
      return null
    }
  }, [isAuthenticated, token])

  const saveCharacter = useCallback(async (characterData: CharacterData) => {
    if (!isAuthenticated || !token) {
      return null
    }

    try {
      const response = await fetch(`${API_BASE}/api/game/character/save`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify(characterData)
      })

      if (!response.ok) {
        throw new Error(`Erreur sauvegarde: ${response.status}`)
      }

      const result = await response.json()
      console.log('✅ Personnage sauvegardé')
      return result.character

    } catch (error) {
      console.error('❌ Erreur sauvegarde personnage:', error)
      return null
    }
  }, [isAuthenticated, token])

  const endGame = useCallback(async () => {
    if (!isAuthenticated || !token) {
      return
    }

    try {
      await fetch(`${API_BASE}/api/game/end`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ runId: 'dummy' })
      })

      console.log('🏁 Partie terminée')

    } catch (error) {
      console.error('❌ Erreur fin de partie:', error)
    }
  }, [isAuthenticated, token])

  const getLeaderboard = useCallback(async () => {
    try {
      const response = await fetch(`${API_BASE}/api/game/leaderboard`)
      
      if (!response.ok) {
        throw new Error(`Erreur leaderboard: ${response.status}`)
      }

      const result = await response.json()
      return result.leaderboard

    } catch (error) {
      console.error('❌ Erreur leaderboard:', error)
      return []
    }
  }, [])

  return {
    saveProgress,
    loadCharacter,
    saveCharacter,
    endGame,
    getLeaderboard,
    isAuthenticated
  }
}
