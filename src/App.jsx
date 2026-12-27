import React, { Suspense, lazy } from 'react'
import { Toaster } from 'react-hot-toast'
import Loader from './components/Features/Loader'
import MusicPlayer from './components/Features/MusicPlayer'
import Header from './components/Layout/Header'
import Footer from './components/Layout/Footer'
import About from './components/Sections/About'
import Resume from './components/Sections/Resume'
import Skills from './components/Sections/Skills'
import Projects from './components/Sections/Projects'
import Contact from './components/Sections/Contact'

import SpotifyPlayer from './components/Features/SpotifyPlayer'
import NotFound from './components/Sections/NotFound'

import GoToTop from './components/Features/GoToTop'
import { PortfolioProvider } from './context/PortfolioContext'

const AdminDashboard = lazy(() => import('./components/Admin/AdminDashboard'))

function App() {
  const isBrowser = typeof window !== 'undefined';
  const rawPath = isBrowser ? window.location.pathname : '/';
  const path = rawPath.length > 1 ? rawPath.replace(/\/+$/, '') : rawPath;

  if (path === '/admin') {
    return (
      <PortfolioProvider>
        <Toaster position="bottom-center" toastOptions={{ style: { background: '#333', color: '#fff' } }} />
        <Suspense
          fallback={
            <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', background: '#0b0e14', color: '#fff' }}>
              Loading Portfolio Studio...
            </div>
          }
        >
          <AdminDashboard />
        </Suspense>
      </PortfolioProvider>
    );
  }

  if (path !== '/') {
    return <NotFound />;
  }

  return (
    <PortfolioProvider>
      <Toaster position="bottom-center" toastOptions={{ style: { background: '#333', color: '#fff' } }} />
      <Loader />
      <MusicPlayer />
      <GoToTop />

      <div id="page">
        <Header />
        <About />
        <Resume />
        <Skills />
        <Projects />
        <SpotifyPlayer />
        <Contact />
        <Footer />
      </div>
    </PortfolioProvider>
  )
}

export default App
