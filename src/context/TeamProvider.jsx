import { useCallback, useEffect, useMemo, useState } from 'react'
import { useAuth } from '../hooks/useAuth.js'
import { fetchTeams } from '../services/teamsApi.js'
import { TeamContext } from './teamContext.js'

const keyFor = (userId) => `tsoma-active-team:${userId}`

// Remembers which workspace is open (personal, or one of the person's teams). Only account
// mode has teams. If the teams cannot be loaded, the person simply stays on their personal
// workspace: this never blocks the app.
export function TeamProvider({ children }) {
  const { configured, user, getToken } = useAuth()
  const userId = user?.id || ''
  const [state, setState] = useState({ teams: [], settled: !configured, error: '' })
  const [chosen, setChosen] = useState('')

  const refresh = useCallback(async () => {
    if (!configured || !userId) return
    try {
      const data = await fetchTeams(await getToken())
      setState({ teams: data.teams || [], settled: true, error: '' })
    } catch (failure) {
      setState({ teams: [], settled: true, error: failure.message })
    }
  }, [configured, userId, getToken])

  useEffect(() => {
    if (!configured) return
    setState({ teams: [], settled: !userId, error: '' })
    try { setChosen(userId ? localStorage.getItem(keyFor(userId)) || '' : '') } catch { setChosen('') }
    refresh()
  }, [configured, userId, refresh])

  const setActiveTeamId = useCallback((teamId) => {
    setChosen(teamId || '')
    try {
      if (teamId) localStorage.setItem(keyFor(userId), teamId)
      else localStorage.removeItem(keyFor(userId))
    } catch { /* remembering is a convenience only */ }
  }, [userId])

  // Only a team the person still belongs to can be open.
  const activeTeam = state.teams.find((team) => team.id === chosen) || null

  const value = useMemo(
    () => ({ teams: state.teams, settled: state.settled, error: state.error, activeTeam, activeTeamId: activeTeam?.id || '', setActiveTeamId, refresh }),
    [state, activeTeam, setActiveTeamId, refresh],
  )
  return <TeamContext.Provider value={value}>{children}</TeamContext.Provider>
}
