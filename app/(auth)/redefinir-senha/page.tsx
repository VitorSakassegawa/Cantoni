'use client'

import Image from 'next/image'
import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { toast } from 'sonner'

function getErrorMessage(error: unknown, fallback: string) {
  return error instanceof Error ? error.message : fallback
}

type RecoveryCredential = {
  accessToken?: string
  refreshToken?: string
  tokenHash?: string
}

export default function ResetPasswordPage() {
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [validatingLink, setValidatingLink] = useState(true)
  const [credential, setCredential] = useState<RecoveryCredential | null>(null)
  const router = useRouter()

  useEffect(() => {
    // SECURITY: the reset must be driven by the recovery credential in the link,
    // never by an ambient session. We read it from the URL and, if it is absent,
    // redirect to login instead of operating on whoever is currently logged in.
    const hashParams = new URLSearchParams(
      window.location.hash.startsWith('#') ? window.location.hash.slice(1) : ''
    )
    const queryParams = new URLSearchParams(window.location.search)

    const type = hashParams.get('type') || queryParams.get('type')
    const accessToken = hashParams.get('access_token') || queryParams.get('access_token') || undefined
    const refreshToken = hashParams.get('refresh_token') || queryParams.get('refresh_token') || undefined
    const tokenHash = queryParams.get('token_hash') || hashParams.get('token_hash') || undefined

    const hasTokenPair = Boolean(accessToken && refreshToken)
    const hasTokenHash = Boolean(tokenHash) && (type === 'recovery' || !type)

    if (!hasTokenPair && !hasTokenHash) {
      toast.error('Link de redefinição inválido ou expirado. Solicite um novo e-mail.')
      router.replace('/login')
      return
    }

    setCredential(
      hasTokenPair ? { accessToken, refreshToken } : { tokenHash }
    )
    // Strip the credential from the address bar so it isn't left in history.
    window.history.replaceState({}, document.title, window.location.pathname)
    setValidatingLink(false)
  }, [router])

  async function handleReset(e: React.FormEvent) {
    e.preventDefault()

    if (password !== confirmPassword) {
      toast.error('As senhas não coincidem.')
      return
    }
    if (!credential) {
      toast.error('Link de redefinição inválido. Solicite um novo e-mail.')
      router.replace('/login')
      return
    }

    setLoading(true)
    try {
      const response = await fetch('/api/auth/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password, ...credential }),
      })
      const data = (await response.json()) as { error?: string }

      if (!response.ok) {
        throw new Error(data.error || 'Erro ao redefinir senha.')
      }

      toast.success('Senha redefinida com sucesso!')
      router.push('/login')
    } catch (error: unknown) {
      toast.error(getErrorMessage(error, 'Erro ao redefinir senha.'))
    } finally {
      setLoading(false)
    }
  }

  if (validatingLink) {
    return (
      <div className="relative flex min-h-screen items-center justify-center p-4">

        <div className="relative z-10 w-full max-w-md">
          <Card className="glass-card overflow-hidden border-none">
            <CardHeader className="pb-2 text-center">
              <CardTitle className="text-base font-semibold text-slate-900">Validando link</CardTitle>
              <CardDescription className="text-sm text-slate-600">
                Aguarde enquanto preparamos sua redefinição de senha
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="py-6 text-center text-sm font-medium text-slate-500">
                Estamos conferindo a autenticidade do link enviado por e-mail.
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    )
  }

  return (
    <div className="relative flex min-h-screen items-center justify-center p-4">

      <div className="relative z-10 w-full max-w-md">
        <div className="mb-10 text-center">
          <div className="mb-4 inline-flex">
            <Image
              src="/logo-cantoni.svg"
              alt="Cantoni English School"
              width={88}
              height={88}
              priority
              className="h-[88px] w-[88px] dark:invert"
            />
          </div>
          <p className="text-sm text-slate-600">
            Portal acadêmico
          </p>
        </div>

        <Card className="glass-card overflow-hidden border-none">
          <CardHeader className="pb-2 text-center">
            <CardTitle className="text-base font-semibold text-slate-900">Nova senha</CardTitle>
            <CardDescription className="text-sm text-slate-600">
              Escolha uma senha forte para sua segurança
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleReset} className="space-y-5">
              <div className="space-y-1.5">
                <Label htmlFor="password" className="text-sm font-medium text-slate-700">
                  Nova senha
                </Label>
                <Input
                  id="password"
                  type="password"
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="confirmPassword" className="text-sm font-medium text-slate-700">
                  Confirmar senha
                </Label>
                <Input
                  id="confirmPassword"
                  type="password"
                  placeholder="••••••••"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  required
                />
              </div>

              <Button
                type="submit"
                className="w-full"
                disabled={loading}
              >
                {loading ? 'Salvando...' : 'Salvar nova senha'}
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
