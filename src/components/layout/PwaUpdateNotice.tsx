import { useRegisterSW } from 'virtual:pwa-register/react'

export function PwaUpdateNotice() {
  const { needRefresh: [needRefresh], updateServiceWorker } = useRegisterSW()
  if (!needRefresh) return null
  return <div className="pwa-update"><span>Hay una nueva versión disponible.</span><button onClick={() => void updateServiceWorker(true)}>Actualizar</button></div>
}
