import { Navigate } from 'react-router-dom'
import LoadingScreen from '../../components/ui/LoadingScreen.jsx'
import { useAuth } from '../../hooks/useAuth.js'

// The address "/" has no page of its own: members go to the app, everyone else to sign in.
// The old landing page still exists at /welcome and can be put back on "/" by changing one route.
function HomeRedirect() {
  const { loading, user } = useAuth()
  if (loading) return <LoadingScreen />
  return <Navigate to={user ? '/dashboard' : '/login'} replace />
}

export default HomeRedirect
