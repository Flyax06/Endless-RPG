// API helpers pour la persistance
const API_BASE = 'http://localhost:3004' // Serveur d'authentification

export async function saveProgress(runId: string | null, payload: any) {
  const res = await fetch(`${API_BASE}/api/run/progress`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ runId, ...payload })
  })
  return res.json()
}

export async function saveLoot(loot: any) {
  const res = await fetch(`${API_BASE}/api/loot`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(loot)
  })
  return res.json()
}

export async function getLeaderboard() {
  const res = await fetch(`${API_BASE}/api/leaderboard`)
  return res.json()
}

export async function endRun(runId: string) {
  const res = await fetch(`${API_BASE}/api/run/end`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ runId })
  })
  return res.json()
}
