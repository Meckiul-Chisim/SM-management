import { useContext } from 'react'
import { TeamContext } from '../context/teamContext.js'

export const useTeams = () => useContext(TeamContext)
