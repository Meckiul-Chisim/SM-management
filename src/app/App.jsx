import { Fragment } from 'react'
import { RouterProvider } from 'react-router-dom'
import { router } from './router.jsx'
import { ToastProvider } from '../context/ToastProvider.jsx'
import { AuthProvider } from '../context/AuthProvider.jsx'
import { BillingProvider } from '../context/BillingProvider.jsx'
import { WorkspaceProvider } from '../context/WorkspaceProvider.jsx'
import UpdateBanner from '../components/ui/UpdateBanner.jsx'
import PWAInstallPrompt from '../components/ui/PWAInstallPrompt.jsx'

function App() {
  return (
    <AuthProvider>
      <BillingProvider>
        <WorkspaceProvider>
          <ToastProvider>
            <Fragment>
              <RouterProvider router={router} />
              <PWAInstallPrompt />
              <UpdateBanner />
            </Fragment>
          </ToastProvider>
        </WorkspaceProvider>
      </BillingProvider>
    </AuthProvider>
  )
}

export default App
