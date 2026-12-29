import './address'
import { createRoot } from 'react-dom/client'
import './index.css'
import { online } from './backend/client'
import Root from './Root'
import { inject } from '@vercel/analytics'
// counts visits for the Analytics page in Vercel; only the plain address is sent, never a sign-in code or a comic's id
if (__WEB__) inject({ beforeSend: e => ({ ...e, url: location.origin + '/' }) })
const root = createRoot(document.getElementById('root')!)
if (__WEB__ && !online) root.render(<main className="unset"><h1 className="t-title font-serif">The library is not connected yet</h1><p className="t-body">Set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY for this deployment, then deploy again. docs/deploy.md has the steps.</p></main>)
else root.render(<Root />)
