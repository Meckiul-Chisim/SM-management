import BrandLogo from '../layout/HavenLogo.jsx'

// Full-screen loading state: the app logo with a short message underneath.
function LoadingScreen({ message = 'Loading…' }) {
  return (
    <div className="mp-loading" role="status">
      <BrandLogo />
      <p>{message}</p>
    </div>
  )
}

export default LoadingScreen
