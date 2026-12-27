import React from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'

const redirect = window.sessionStorage.redirect
if (redirect) {
  window.sessionStorage.removeItem('redirect')
  try {
    const target = new URL(redirect)
    if (target.origin === window.location.origin) {
      window.history.replaceState(null, '', `${target.pathname}${target.search}${target.hash}`)
    }
  } catch {
    // Ignore malformed fallback values and let the application load normally.
  }
}

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
)
