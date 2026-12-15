'use client'
export const dynamic = 'force-dynamic'

import PageHeader from '@/components/dashboard/PageHeader'
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

import { maskCPF, maskPhone, maskDate } from '@/lib/utils'
import { User, Mail, Phone, Fingerprint, Calendar } from 'lucide-react'
import { toast } from 'sonner'

export default function NovoAlunoPage() {
  const router = useRouter()
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  // Aluno form
  const [nome, setNome] = useState('')
  const [email, setEmail] = useState('')
  const [telefone, setTelefone] = useState('')
  const [cpf, setCpf] = useState('')
  const [birthDateDisplay, setBirthDateDisplay] = useState('')

  async function handleCriarAluno(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    setError('')

    // 1. Validation Logic
    if (!email.includes('@') || !email.includes('.')) {
      setError('Por favor, insira um e-mail válido (ex: joao@exemplo.com)')
      setLoading(false)
      return
    }

    const cleanPhone = telefone.replace(/\D/g, '')
    if (cleanPhone.length > 0 && cleanPhone.length < 10) {
      setError('O WhatsApp deve ter pelo menos 10 dígitos (DDD + número)')
      setLoading(false)
      return
    }

    const cleanCPF = cpf.replace(/\D/g, '')
    if (cleanCPF.length !== 11) {
      setError('O CPF é obrigatório e deve ter exatamente 11 dígitos')
      setLoading(false)
      return
    }

    let isoBirthDate = null
    if (birthDateDisplay.length > 0) {
      if (birthDateDisplay.length !== 10) {
        setError('A data de nascimento deve estar no formato DD/MM/AAAA')
        setLoading(false)
        return
      }

      const [dStr, mStr, yStr] = birthDateDisplay.split('/')
      const d = parseInt(dStr)
      const m = parseInt(mStr)
      const y = parseInt(yStr)

      if (m < 1 || m > 12) {
        setError('O mês de nascimento deve ser entre 01 e 12')
        setLoading(false)
        return
      }

      if (d < 1 || d > 31) {
        setError('O dia de nascimento é inválido')
        setLoading(false)
        return
      }

      if (y < 1920 || y > new Date().getFullYear()) {
        setError('O ano de nascimento é inválido')
        setLoading(false)
        return
      }

      isoBirthDate = `${yStr}-${mStr}-${dStr}`
    }

    try {
      const res = await fetch('/api/alunos/criar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ nome, email, telefone, cpf, birthDate: isoBirthDate }),
      })
      const data = await res.json()

      if (!res.ok) {
        if (data.error?.includes('profiles_email_key')) throw new Error('Este e-mail já está cadastrado no sistema')
        if (data.error?.includes('profiles_pkey')) throw new Error('Este aluno já possui um perfil ativo')
        if (data.error?.includes('User already registered')) throw new Error('Este e-mail já está em uso por outro usuário')
        
        throw new Error(data.error || 'Erro ao criar aluno')
      }

      if (data.emailWarning) {
        toast.warning(data.emailWarning)
      } else {
        toast.success('Aluno criado e link de primeiro acesso enviado por e-mail.')
      }

      router.push(`/professor/alunos/${data.alunoId}`)
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao criar aluno')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="max-w-6xl mx-auto space-y-10 pb-20 animate-fade-in">
      <PageHeader title="Matricular aluno" description="Comece pelos dados básicos; o contrato vem depois do teste de nível" />

      <div className="grid md:grid-cols-3 gap-10">
        <div className="md:col-span-2 space-y-8">
          <Card className="border-none overflow-hidden bg-white rounded-xl transition-colors">
            <CardHeader className="pb-8 bg-slate-50 border-b border-slate-100">
              <CardTitle className="flex items-center gap-2 text-base font-semibold text-slate-900">
                Informações Pessoais
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-10">
              <form onSubmit={handleCriarAluno} className="space-y-8">
                <div className="grid sm:grid-cols-2 gap-6">
                  <div className="col-span-2 space-y-2.5">
                    <Label htmlFor="novo-nome" className="text-sm font-medium text-slate-700">Nome Completo</Label>
                    <div className="relative group/input">
                      <User className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-300 group-focus-within/input:text-blue-500 transition-colors" />
                      <Input
                        className="pl-12 h-11 rounded-lg border-slate-300 bg-white focus:border-blue-500 focus:ring-4 focus:ring-blue-500/5 transition-colors font-medium text-slate-900"
                        id="novo-nome" value={nome}
                        onChange={e => setNome(e.target.value)}
                        placeholder="Ex: João Silva"
                        required
                      />
                    </div>
                  </div>

                  <div className="space-y-2.5">
                    <Label htmlFor="novo-email" className="text-sm font-medium text-slate-700">E-mail</Label>
                    <div className="relative group/input">
                      <Mail className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-300 group-focus-within/input:text-blue-500 transition-colors" />
                      <Input
                        className="pl-12 h-11 rounded-lg border-slate-300 bg-white focus:border-blue-500 focus:ring-4 focus:ring-blue-500/5 transition-colors font-medium text-slate-900"
                        type="email"
                        id="novo-email" value={email}
                        onChange={e => setEmail(e.target.value)}
                        placeholder="joao@exemplo.com"
                        required
                      />
                    </div>
                  </div>

                  <div className="space-y-2.5">
                    <Label htmlFor="novo-phone" className="text-sm font-medium text-slate-700">WhatsApp</Label>
                    <div className="relative group/input">
                      <Phone className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-300 group-focus-within/input:text-blue-500 transition-colors" />
                      <Input
                        className="pl-12 h-11 rounded-lg border-slate-300 bg-white focus:border-blue-500 focus:ring-4 focus:ring-blue-500/5 transition-colors font-medium text-slate-900"
                        id="novo-phone" value={telefone}
                        onChange={e => setTelefone(maskPhone(e.target.value))}
                        placeholder="(00) 00000-0000"
                      />
                    </div>
                  </div>

                  <div className="space-y-2.5">
                    <Label htmlFor="novo-cpf" className="text-sm font-medium text-slate-700">CPF para Contrato</Label>
                    <div className="relative group/input">
                      <Fingerprint className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-300 group-focus-within/input:text-blue-500 transition-colors" />
                      <Input
                        className="pl-12 h-11 rounded-lg border-slate-300 bg-white focus:border-blue-500 focus:ring-4 focus:ring-blue-500/5 transition-colors font-medium text-slate-900"
                        id="novo-cpf" value={cpf}
                        onChange={e => setCpf(maskCPF(e.target.value))}
                        placeholder="000.000.000-00"
                        required
                      />
                    </div>
                  </div>

                  <div className="space-y-2.5">
                    <Label htmlFor="novo-birth" className="text-sm font-medium text-slate-700">Data de Nascimento</Label>
                    <div className="relative group/input">
                      <Calendar className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-300 group-focus-within/input:text-blue-500 transition-colors" />
                      <Input
                        className="pl-12 h-11 rounded-lg border-slate-300 bg-white focus:border-blue-500 focus:ring-4 focus:ring-blue-500/5 transition-colors font-medium text-slate-900"
                        type="text"
                        placeholder="DD/MM/AAAA"
                        id="novo-birth" value={birthDateDisplay}
                        onChange={e => setBirthDateDisplay(maskDate(e.target.value))}
                      />
                    </div>
                  </div>
                </div>

                {error && <p role="alert" className="text-red-500 text-xs font-medium">{error}</p>}

                <div className="pt-6 flex justify-end gap-3">
                  <Button 
                    type="submit" 
                    disabled={loading}
                    className="h-11 px-10 rounded-lg lms-gradient text-white font-medium text-sm transition-colors"
                  >
                    {loading ? 'Criando perfil...' : 'Cadastrar e avançar'}
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </div>

        {/* Sidebar Info/Tips */}
        <div className="space-y-6">
          <h2 className="text-base font-semibold text-slate-900">Próximos passos</h2>
          <ol className="list-decimal space-y-3 pl-5 text-sm leading-relaxed text-slate-600">
            <li>O aluno recebe o link de primeiro acesso por e-mail e pode instalar o portal no celular.</li>
            <li>Ele faz o teste de nível.</li>
            <li>Com o resultado, você configura o contrato.</li>
          </ol>
        </div>
      </div>
    </div>
  )
}
