import { useLocation } from 'react-router-dom'

// The content block is keyed by the address, so each page fades in when you move between pages.
function MainContent({ children }) {
  const { pathname } = useLocation()
  return (
    <main
      id="main-content"
      tabIndex={-1}
      className="haven-main mx-auto min-h-[calc(100vh-4rem)] w-full max-w-[1480px] px-4 py-6 outline-none sm:px-7 sm:py-8 xl:px-10"
    >
      <div key={pathname} className="haven-page-content workspace-enter">{children}</div>
    </main>
  )
}

export default MainContent
