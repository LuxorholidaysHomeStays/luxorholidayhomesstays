import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.jsx'
import './index.css'
import { BrowserRouter } from 'react-router-dom'

// A lazily imported page chunk can fail to download when the web server is
// restarting (deploy / dev server reboot). Vite reports that via
// `vite:preloadError`; reload once so the user lands on the fresh page
// instead of being left on the ErrorBoundary fallback.
window.addEventListener('vite:preloadError', (event) => {
  event.preventDefault();
  try {
    const key = 'luxorChunkReloadAt';
    const last = Number(sessionStorage.getItem(key) || 0);
    if (Date.now() - last > 10000) {
      sessionStorage.setItem(key, String(Date.now()));
      window.location.reload();
    }
  } catch {
    window.location.reload();
  }
});

// Render the React application.
// StrictMode is intentionally omitted: in dev it double-invokes every mount
// effect, which doubled every API/DB request on page load (Profile previously
// fired duplicate profile/favorites/bookings/reviews/villas calls) and made
// the dev server noticeably slower than production.
ReactDOM.createRoot(document.getElementById('root')).render(
  <BrowserRouter>
    <App />
  </BrowserRouter>,
)

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  });
}
