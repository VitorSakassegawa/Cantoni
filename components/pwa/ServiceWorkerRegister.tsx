'use client'

import { useEffect } from 'react'
import { toast } from 'sonner'

export default function ServiceWorkerRegister() {
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return
    // A service worker in development caches stale bundles and hides changes.
    if (process.env.NODE_ENV !== 'production') return

    // The worker activates as soon as it installs (skipWaiting), so the open
    // tab can end up running old scripts against a new worker. Tell the user
    // instead of leaving the mismatch silent. A first install has no previous
    // controller and needs no notice.
    const hadController = Boolean(navigator.serviceWorker.controller)
    const onControllerChange = () => {
      if (!hadController) return
      toast.info('Nova versão do portal disponível.', {
        duration: Infinity,
        action: { label: 'Atualizar', onClick: () => window.location.reload() },
      })
    }
    navigator.serviceWorker.addEventListener('controllerchange', onControllerChange)

    const register = async () => {
      try {
        const registration = await navigator.serviceWorker.register('/sw.js')
        await registration.update()
      } catch (error) {
        console.error('Failed to register service worker', error)
      }
    }

    void register()

    return () => navigator.serviceWorker.removeEventListener('controllerchange', onControllerChange)
  }, [])

  return null
}
