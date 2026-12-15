'use client'
export const dynamic = 'force-dynamic'

import PageHeader from '@/components/dashboard/PageHeader'
import { use, useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'

import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { formatDateOnly, maskCPF, maskDate, maskPhone } from '@/lib/utils'
import { toast } from 'sonner'
import { AlertCircle, Calendar, ChevronLeft, Fingerprint, GraduationCap, Phone, User } from 'lucide-react'

type StudentEditableProfile = {
  id: string
  full_name?: string | null
  phone?: string | null
  cpf?: string | null
  birth_date?: string | null
  data_inscricao?: string | null
  nivel?: string | null
}

export default function ProfessorEditAlunoPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params)
  const router = useRouter()
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [profile, setProfile] = useState<StudentEditableProfile | null>(null)
  const [birthDateDisplay, setBirthDateDisplay] = useState('')
  const [inscricaoDateDisplay, setInscricaoDateDisplay] = useState('')

  useEffect(() => {
    async function loadProfile() {
      const response = await fetch(`/api/professor/alunos/perfil?id=${id}`)
      if (!response.ok) {
        setLoading(false)
        return
      }

      const data = (await response.json()) as StudentEditableProfile

      const typedProfile = data ?? null
      setProfile(typedProfile)
      if (typedProfile?.birth_date) {
        setBirthDateDisplay(formatDateOnly(typedProfile.birth_date))
      }
      if (typedProfile?.data_inscricao) {
        setInscricaoDateDisplay(formatDateOnly(typedProfile.data_inscricao))
      }
      setLoading(false)
    }

    void loadProfile()
  }, [id])

  async function handleUpdate(e: React.FormEvent) {
    e.preventDefault()
    setSaving(true)

    let isoBirthDate = null
    if (birthDateDisplay && birthDateDisplay.length === 10) {
      const [d, m, y] = birthDateDisplay.split('/')
      isoBirthDate = `${y}-${m}-${d}`
    }

    let isoInscricaoDate = null
    if (inscricaoDateDisplay && inscricaoDateDisplay.length === 10) {
      const [d, m, y] = inscricaoDateDisplay.split('/')
      isoInscricaoDate = `${y}-${m}-${d}`
    }

    try {
      const res = await fetch('/api/professor/alunos/update', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          aluno_id: id,
          full_name: profile?.full_name,
          phone: profile?.phone,
          cpf: profile?.cpf,
          birth_date: isoBirthDate,
          data_inscricao: isoInscricaoDate,
          nivel: profile?.nivel,
        }),
      })

      if (!res.ok) throw new Error('Erro ao atualizar perfil do aluno')
      toast.success('Perfil atualizado com sucesso!')
      router.push(`/professor/alunos/${id}`)
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Erro ao atualizar perfil do aluno')
    } finally {
      setSaving(false)
    }
  }

  if (loading) return <div className="p-8 text-center text-gray-500">Carregando...</div>

  return (
    <div className="max-w-3xl mx-auto space-y-10 pb-20 animate-fade-in">
      <Link href={`/professor/alunos/${id}`} className="flex min-h-6 items-center gap-2 text-slate-400 hover:text-blue-600 transition-colors font-medium text-xs group">
        <ChevronLeft className="w-4 h-4 transition-transform" />
        Voltar para o aluno
      </Link>

      <PageHeader title={profile?.full_name || 'Aluno'} description="Editar dados cadastrais" />

      <Card className="glass-card border-none overflow-hidden">
        <CardHeader className="pb-6 bg-slate-50 border-b border-slate-100/50">
          <CardTitle className="flex items-center gap-2 text-base font-semibold text-slate-900">
            Informações Cadastrais
          </CardTitle>
        </CardHeader>
        <CardContent className="pt-10">
          <form onSubmit={handleUpdate} className="space-y-10">
            <div className="grid gap-8 sm:grid-cols-2">
              <div className="space-y-2.5">
                <Label htmlFor="idp-nome" className="text-sm font-medium text-slate-700">Nome Completo</Label>
                <div className="relative group/input">
                  <User className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-300 group-focus-within/input:text-blue-500 transition-colors" />
                  <Input className="pl-12 h-11 rounded-lg border-slate-300 bg-white focus:border-blue-500 focus:ring-4 focus:ring-blue-500/5 transition-colors font-medium text-slate-900" id="idp-nome" value={profile?.full_name || ''} onChange={(e) => setProfile((current) => ({ ...(current || { id }), full_name: e.target.value }))} required />
                </div>
              </div>

              <div className="space-y-2.5">
                <Label htmlFor="idp-nivel" className="text-sm font-medium text-slate-700">Nível de Inglês</Label>
                <div className="relative group/input">
                  <GraduationCap className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-300 group-focus-within/input:text-blue-500 transition-colors" />
                  <Input className="pl-12 h-11 rounded-lg border-slate-300 bg-white focus:border-blue-500 focus:ring-4 focus:ring-blue-500/5 transition-colors font-medium text-slate-900" id="idp-nivel" value={profile?.nivel || ''} onChange={(e) => setProfile((current) => ({ ...(current || { id }), nivel: e.target.value }))} />
                </div>
              </div>

              <div className="space-y-2.5">
                <Label htmlFor="idp-cpf" className="text-sm font-medium text-slate-700">CPF para Contrato</Label>
                <div className="relative group/input">
                  <Fingerprint className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-300 group-focus-within/input:text-blue-500 transition-colors" />
                  <Input className="pl-12 h-11 rounded-lg border-slate-300 bg-white focus:border-blue-500 focus:ring-4 focus:ring-blue-500/5 transition-colors font-medium text-slate-900" placeholder="000.000.000-00" id="idp-cpf" value={profile?.cpf || ''} onChange={(e) => setProfile((current) => ({ ...(current || { id }), cpf: maskCPF(e.target.value) }))} />
                </div>
              </div>

              <div className="space-y-2.5">
                <Label htmlFor="idp-phone" className="text-sm font-medium text-slate-700">WhatsApp Celular</Label>
                <div className="relative group/input">
                  <Phone className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-300 group-focus-within/input:text-blue-500 transition-colors" />
                  <Input className="pl-12 h-11 rounded-lg border-slate-300 bg-white focus:border-blue-500 focus:ring-4 focus:ring-blue-500/5 transition-colors font-medium text-slate-900" placeholder="(00) 00000-0000" id="idp-phone" value={profile?.phone || ''} onChange={(e) => setProfile((current) => ({ ...(current || { id }), phone: maskPhone(e.target.value) }))} />
                </div>
              </div>

              <div className="space-y-2.5">
                <Label htmlFor="idp-birth" className="text-sm font-medium text-slate-700">Data de Nascimento</Label>
                <div className="relative group/input">
                  <Calendar className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-300 group-focus-within/input:text-blue-500 transition-colors" />
                  <Input type="text" className="pl-12 h-11 rounded-lg border-slate-300 bg-white focus:border-blue-500 focus:ring-4 focus:ring-blue-500/5 transition-colors font-medium text-slate-900" placeholder="DD/MM/AAAA" id="idp-birth" value={birthDateDisplay} onChange={(e) => setBirthDateDisplay(maskDate(e.target.value))} />
                </div>
              </div>

              <div className="space-y-2.5">
                <Label htmlFor="idp-matricula" className="text-sm font-medium text-slate-700">Data de Matrícula</Label>
                <div className="relative group/input">
                  <Calendar className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-300 group-focus-within/input:text-blue-500 transition-colors" />
                  <Input type="text" className="pl-12 h-11 rounded-lg border-slate-300 bg-white focus:border-blue-500 focus:ring-4 focus:ring-blue-500/5 transition-colors font-medium text-slate-900" placeholder="DD/MM/AAAA" id="idp-matricula" value={inscricaoDateDisplay} onChange={(e) => setInscricaoDateDisplay(maskDate(e.target.value))} />
                </div>
              </div>
            </div>

            <div className="pt-6 flex justify-end items-center gap-6">
              <Button type="submit" disabled={saving} className="h-11 px-10 rounded-lg lms-gradient text-white font-medium text-sm transition-all disabled:opacity-50">
                {saving ? 'Salvando...' : 'Salvar alterações'}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <div className="bg-blue-50/50 border border-blue-100 rounded-xl p-8 flex items-start gap-6 relative overflow-hidden">
        <div className="w-12 h-12 rounded-lg bg-blue-100 text-blue-600 flex items-center justify-center shrink-0">
          <AlertCircle className="w-6 h-6" />
        </div>
        <div className="space-y-1">
          <p className="font-medium text-blue-900 text-sm">Gestão do Aluno</p>
          <p className="text-xs text-blue-800 leading-relaxed">
            Como professor, você tem autonomia para atualizar os dados cadastrais e o nível do aluno. Isso garante que contratos e certificados sejam emitidos corretamente.
          </p>
        </div>
      </div>
    </div>
  )
}
