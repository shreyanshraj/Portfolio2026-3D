import { createRoot } from 'react-dom/client'
import { Analytics } from '@vercel/analytics/react'
import App from './App'
import { startAnalytics } from './analytics'
import './styles.css'

// Vercel Web Analytics (visits, referrers, countries). Left out of dev, where it
// loads a debug script, and of the inline build, which isn't hosted on Vercel.
const VERCEL_ANALYTICS = import.meta.env.PROD && import.meta.env.MODE !== 'inline'

// No StrictMode: its double mount leaves drei's first <Html> overlay empty.
createRoot(document.getElementById('root')!).render(
  <>
    <App />
    {VERCEL_ANALYTICS && <Analytics />}
  </>
)
startAnalytics()
