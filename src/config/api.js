const configured = (import.meta.env.VITE_API_BASE_URL || '').trim()

// When the app is opened from a LAN IP/device (e.g. http://192.168.1.44:5174),
// an API URL hard-coded to localhost would point at the phone/other machine
// instead of this backend host. Rewrite loopback hosts to the page hostname.
function resolveLanApiBase(raw) {
  if (!raw || typeof window === 'undefined') return raw
  try {
    const url = new URL(raw)
    const loopback = new Set(['localhost', '127.0.0.1', '::1', '[::1]'])
    const pageHost = window.location.hostname
    if (loopback.has(url.hostname) && pageHost && !loopback.has(pageHost)) {
      url.hostname = pageHost
      return url.toString().replace(/\/$/, '')
    }
  } catch { /* keep raw */ }
  return raw
}

export const API_BASE_URL = resolveLanApiBase(configured || (import.meta.env.DEV ? 'http://localhost:9000' : ''))
export const API_BASE_URL_MISSING = !API_BASE_URL

export function requireApiBaseUrl() {
  if (API_BASE_URL_MISSING) {
    throw new Error('The server address is not configured for this deployment. Please set VITE_API_BASE_URL.')
  }
}
