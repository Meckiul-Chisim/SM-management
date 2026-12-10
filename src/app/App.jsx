import { RouterProvider } from 'react-router-dom'
import { router } from './router.jsx'
import { ToastProvider } from '../context/ToastProvider.jsx'
import { AuthProvider } from '../context/AuthProvider.jsx'
import { BillingProvider } from '../context/BillingProvider.jsx'
import { WorkspaceProvider } from '../context/WorkspaceProvider.jsx'

function App() {
  return (
    <AuthProvider>
      <BillingProvider>
        <WorkspaceProvider>
          <ToastProvider>
            <RouterProvider router={router} />
          </ToastProvider>
        </WorkspaceProvider>
      </BillingProvider>
    </AuthProvider>
  )
}

export default App
