import React, { useState, useEffect } from 'react'
import { useGamePersistence } from '../hooks/useGamePersistence'

interface LeaderboardEntry {
  level: number
  highestWave: number
  totalKills: number
  gamesPlayed: number
  user: {
    name: string
  }
}

interface LeaderboardProps {
  isOpen: boolean
  onClose: () => void
}

export default function Leaderboard({ isOpen, onClose }: LeaderboardProps) {
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([])
  const [loading, setLoading] = useState(false)
  const { getLeaderboard } = useGamePersistence()

  useEffect(() => {
    if (isOpen) {
      setLoading(true)
      getLeaderboard().then(data => {
        setLeaderboard(data || [])
        setLoading(false)
      })
    }
  }, [isOpen, getLeaderboard])

  if (!isOpen) return null

  return (
    <div className="auth-overlay">
      <div className="leaderboard-modal">
        <div className="auth-header">
          <h2>🏆 Classement</h2>
          <button className="close-btn" onClick={onClose}>×</button>
        </div>

        {loading ? (
          <div className="loading">Chargement...</div>
        ) : (
          <div className="leaderboard-content">
            {leaderboard.length === 0 ? (
              <p>Aucun joueur pour le moment</p>
            ) : (
              <table className="leaderboard-table">
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Joueur</th>
                    <th>Niveau</th>
                    <th>Meilleure Vague</th>
                    <th>Total Kills</th>
                    <th>Parties</th>
                  </tr>
                </thead>
                <tbody>
                  {leaderboard.map((entry, index) => (
                    <tr key={index} className={index < 3 ? `rank-${index + 1}` : ''}>
                      <td>
                        {index === 0 && '🥇'}
                        {index === 1 && '🥈'}
                        {index === 2 && '🥉'}
                        {index > 2 && (index + 1)}
                      </td>
                      <td className="player-name">{entry.user.name}</td>
                      <td>{entry.level}</td>
                      <td className="wave">{entry.highestWave}</td>
                      <td className="kills">{entry.totalKills.toLocaleString()}</td>
                      <td>{entry.gamesPlayed}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}

        <div className="leaderboard-footer">
          <button className="submit-btn" onClick={onClose}>
            Fermer
          </button>
        </div>
      </div>
    </div>
  )
}
