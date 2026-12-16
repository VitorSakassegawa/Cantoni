'use client'

import { useEffect, useMemo, useState } from 'react'
import { Download, X } from 'lucide-react'

type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>
}

function isIos() {
  if (typeof navigator === 'undefined') return false
  return /iphone|ipad|ipod/i.test(navigator.userAgent)
}

function isStandalone() {
  if (typeof window === 'undefined') return false
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (window.navigator as Navigator & { standalone?: boolean }).standalone === true
  )
}

export default function PwaInstallPrompt() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null)
  const [dismissed, setDismissed] = useState(() =>
    typeof window !== 'undefined' ? window.localStorage.getItem('pwa-install-dismissed') === 'true' : false
  )
  const [installed, setInstalled] = useState(() => isStandalone())

  useEffect(() => {
    const handleBeforeInstallPrompt = (event: Event) => {
      event.preventDefault()
      setDeferredPrompt(event as BeforeInstallPromptEvent)
    }

    const handleInstalled = () => {
      setInstalled(true)
      setDeferredPrompt(null)
      window.localStorage.removeItem('pwa-install-dismissed')
    }

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt)
    window.addEventListener('appinstalled', handleInstalled)

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt)
      window.removeEventListener('appinstalled', handleInstalled)
    }
  }, [])

  const iosMode = useMemo(() => isIos() && !isStandalone(), [])

  if (installed || dismissed) return null
  if (!deferredPrompt && !iosMode) return null

  async function handleInstall() {
    if (!deferredPrompt) return
    await deferredPrompt.prompt()
    const choice = await deferredPrompt.userChoice
    if (choice.outcome === 'dismissed') {
      window.localStorage.setItem('pwa-install-dismissed', 'true')
      setDismissed(true)
    }
    setDeferredPrompt(null)
  }

  function handleDismiss() {
    window.localStorage.setItem('pwa-install-dismissed', 'true')
    setDismissed(true)
  }

  return (
    // A phone and tablet hint: with a mouse there is no home screen to add it to.
    <div className="mobile-safe-top mb-4 surface p-4 pointer-fine:hidden">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <p className="mt-1 text-sm font-semibold text-slate-900">
            Adicione o portal à tela inicial
          </p>
          <p className="mt-1 text-xs leading-relaxed text-slate-500">
            {iosMode
              ? 'No iPhone ou iPad, toque em Compartilhar e depois em "Adicionar à Tela de Início" para abrir como app.'
              : 'Instale o portal para abrir mais rápido, usar em tela cheia e ter uma experiência melhor no celular.'}
          </p>
          <div className="mt-3 flex flex-wrap gap-3">
            {!iosMode ? (
              <button
                type="button"
                onClick={() => void handleInstall()}
                className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-blue-700"
              >
                <Download className="h-4 w-4" />
                Instalar app
              </button>
            ) : null}
            <button
              type="button"
              onClick={handleDismiss}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-500"
            >
              <X className="h-4 w-4" />
              Agora não
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
