import { Toaster } from 'react-hot-toast'
import { BrowserRouter } from 'react-router-dom'
import AppRoutes from './routes/AppRoutes.jsx'

export default function App() {
  return (
    <BrowserRouter>
      <AppRoutes />
      <Toaster
        position="top-center"
        containerStyle={{ top: 'calc(env(safe-area-inset-top) + 16px)' }}
        toastOptions={{ duration: 5000, className: 'text-sm' }}
      />
    </BrowserRouter>
  )
}
