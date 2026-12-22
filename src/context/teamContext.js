import { createContext } from 'react'

// The signed-in person's teams and which workspace is open. Provided by TeamProvider and read
// with useTeams(). Without a provider (for example in a small test) there are simply no teams.
// It lives in its own file so component files only export components.
export const TeamContext = createContext({
  teams: [],
  settled: true,
  error: '',
  activeTeam: null,
  activeTeamId: '',
  setActiveTeamId: () => {},
  refresh: async () => {},
})
