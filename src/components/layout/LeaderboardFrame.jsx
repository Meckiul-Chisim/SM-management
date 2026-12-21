import { useAuth } from '../../hooks/useAuth.js'
import LoadingScreen from '../ui/LoadingScreen.jsx'
import AppLayout from './AppLayout.jsx'
import PublicLayout from './PublicLayout.jsx'

// The leaderboard is open to everyone. Signed-in members see it inside the workspace, with the
// sidebar like every other page; visitors see it in the public frame, with no sign-in needed.
function LeaderboardFrame() {
  const { configured, loading, user } = useAuth()
  if (configured && loading) return <LoadingScreen />
  return user || !configured ? <AppLayout /> : <PublicLayout />
}

export default LeaderboardFrame
