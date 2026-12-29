import { useEffect, useRef } from 'react'
import App from './App'
import { Site } from './creators/Site'
import { depart } from './live/store'
import { useRoute } from './creators/route'
/* The library and the creator pages are separate. The 3D library is only built when somebody visits it;
   while a creator page is open it stays where it was, asleep and out of the keyboard's reach. */
export default function Root() {
  const route = useRoute(), seen = useRef(false); if (!route) seen.current = true
  useEffect(() => { const h = (window as unknown as { library?: { hall: { pause(p: boolean): void; stop?: () => void; cafe: { sound: { set(on: boolean): void } } } } }).library?.hall; h?.pause(!!route); if (route) depart() }, [route])
  return <>{seen.current && <div style={{ height: '100%', visibility: route ? 'hidden' : undefined }} inert={!!route} aria-hidden={route ? true : undefined}><App /></div>}{route && <Site route={route} />}</>
}
