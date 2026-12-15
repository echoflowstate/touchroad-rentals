import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import '@fontsource-variable/overpass/wght.css'
import '@fontsource-variable/inter/wght.css'
import './index.css'
import App from './App'
import { LiveStateProvider } from './state/live'
import { TripProvider } from './state/trip'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <LiveStateProvider>
        <TripProvider>
          <App />
        </TripProvider>
      </LiveStateProvider>
    </BrowserRouter>
  </StrictMode>,
)
