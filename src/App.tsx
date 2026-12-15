/**
 * The route map.
 *
 *   /               Home            SHOP      (main chunk)
 *   /car/:id        CarPage         SHOP      (lazy)
 *   /how-it-works   HowItWorks      SYSTEM    (lazy)
 *   /trips          Trips           BOOKING   (lazy)
 *   /contact        Contact         SYSTEM    (lazy)
 *   /privacy        Privacy         SYSTEM    (lazy)
 *   /owner/*        OwnerApp        OWNER     (lazy, its own chunk, no 3D, its own shell)
 *   *               NotFound        SYSTEM    (lazy)
 *
 * Every public route renders inside SiteShell (header, footer, tab bar).
 */
import { lazy, Suspense, useEffect } from 'react'
import { Route, Routes, useLocation } from 'react-router-dom'
import Home from './pages/Home'
import { SiteShell } from './system/SiteShell'

const CarPage = lazy(() => import('./pages/CarPage'))
const HowItWorks = lazy(() => import('./pages/HowItWorks'))
const Trips = lazy(() => import('./pages/Trips'))
const Contact = lazy(() => import('./pages/Contact'))
const Privacy = lazy(() => import('./pages/Privacy'))
const NotFound = lazy(() => import('./pages/NotFound'))
const OwnerApp = lazy(() => import('./owner/OwnerApp'))

function ScrollToTop() {
  const { pathname, hash } = useLocation()
  useEffect(() => {
    if (hash) {
      const el = document.getElementById(decodeURIComponent(hash.slice(1)))
      if (el) {
        el.scrollIntoView()
        return
      }
    }
    window.scrollTo(0, 0)
  }, [pathname, hash])
  return null
}

export function App() {
  return (
    <>
      <ScrollToTop />
      <Suspense fallback={<div className="min-h-screen bg-asphalt" aria-busy="true" />}>
        <Routes>
          <Route path="/owner/*" element={<OwnerApp />} />
          <Route element={<SiteShell />}>
            <Route index element={<Home />} />
            <Route path="car/:id" element={<CarPage />} />
            <Route path="how-it-works" element={<HowItWorks />} />
            <Route path="trips" element={<Trips />} />
            <Route path="contact" element={<Contact />} />
            <Route path="privacy" element={<Privacy />} />
            <Route path="*" element={<NotFound />} />
          </Route>
        </Routes>
      </Suspense>
    </>
  )
}

export default App
