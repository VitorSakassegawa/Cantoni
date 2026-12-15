import PageHeader from '@/components/dashboard/PageHeader'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { createClient } from '@/lib/supabase/server'
import { FileCheck2, GraduationCap } from 'lucide-react'
import ExternalSignatureGuide from '@/components/documents/ExternalSignatureGuide'
import ExternalSignatureStatusBadge from '@/components/documents/ExternalSignatureStatusBadge'
import { formatDateOnly } from '@/lib/utils'

type ContractRow = {
  id: number
  data_inicio: string
  data_fim: string
  status: string
  tipo_contrato: string
}

type IssuanceRow = {
  id: number
  contract_id: number
  kind: 'contract' | 'enrollment_declaration'
  version: number
  status: string
  created_at: string
  external_signature_status?: string | null
}

const TIPO_CONTRATO_LABELS: Record<string, string> = {
  semestral: 'Semestral',
  'ad-hoc': 'Personalizado',
}
const CONTRATO_STATUS_LABELS: Record<string, string> = {
  ativo: 'Ativo',
  pendente: 'Pendente',
  encerrado: 'Encerrado',
}
function humanizeToken(value?: string | null) {
  if (!value) return ''
  return value.charAt(0).toUpperCase() + value.slice(1).replace(/_/g, ' ')
}

export default async function AlunoDocumentosPage() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const { data: profile } = await supabase
    .from('profiles')
    .select('role')
    .eq('id', user.id)
    .single()

  if (profile?.role === 'professor') redirect('/professor')

  const { data: contratos } = await supabase
    .from('contratos')
    .select('id, data_inicio, data_fim, status, tipo_contrato')
    .eq('aluno_id', user.id)
    .neq('status', 'cancelado')
    .order('data_inicio', { ascending: false })

  const contractRows = (contratos || []) as ContractRow[]
  const contractIds = contractRows.map((contrato) => contrato.id)

  const { data: issuances } = contractIds.length
    ? await supabase
        .from('document_issuances')
        .select('id, contract_id, kind, version, status, created_at, external_signature_status')
        .in('contract_id', contractIds)
        .order('version', { ascending: false })
    : { data: [] as IssuanceRow[] }

  const latestIssuanceMap = new Map<string, IssuanceRow>()
  for (const issuance of (issuances || []) as IssuanceRow[]) {
    const key = `${issuance.contract_id}:${issuance.kind}`
    if (!latestIssuanceMap.has(key)) {
      latestIssuanceMap.set(key, issuance)
    }
  }

  return (
    <div className="mx-auto max-w-6xl animate-fade-in space-y-10 pb-20">
      <PageHeader title="Documentos" description="Contrato e declaração prontos para imprimir ou salvar em PDF" />

      <ExternalSignatureGuide audience="student" />

      {contractRows.length > 0 ? (
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
          {contractRows.map((contrato) => {
            const contractIssuance = latestIssuanceMap.get(`${contrato.id}:contract`)
            const declarationIssuance = latestIssuanceMap.get(`${contrato.id}:enrollment_declaration`)

            return (
              <Card key={contrato.id} className="glass-card overflow-hidden">
                <CardHeader className="border-b border-slate-100">
                  <CardTitle className="text-base font-semibold text-slate-900">
                    Contrato #{contrato.id}
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-5 pt-6">
                  <div>
                    <p className="text-sm font-semibold text-slate-900">
                      {formatDateOnly(contrato.data_inicio)} - {formatDateOnly(contrato.data_fim)}
                    </p>
                    <p className="mt-2 text-xs font-medium text-slate-400">
                      Plano {TIPO_CONTRATO_LABELS[contrato.tipo_contrato] ?? humanizeToken(contrato.tipo_contrato)} ·{' '}
                      {CONTRATO_STATUS_LABELS[contrato.status] ?? humanizeToken(contrato.status)}
                    </p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <Badge
                        variant="outline"
                        className="border-slate-200 text-xs font-medium text-slate-500"
                      >
                        {contractIssuance
                          ? `Contrato emitido · versão ${contractIssuance.version}`
                          : 'Prévia do contrato'}
                      </Badge>
                      <Badge
                        variant="outline"
                        className="border-slate-200 text-xs font-medium text-slate-500"
                      >
                        {declarationIssuance
                          ? `Declaração emitida · versão ${declarationIssuance.version}`
                          : 'Prévia da declaração'}
                      </Badge>
                      {contractIssuance ? (
                        <ExternalSignatureStatusBadge
                          status={contractIssuance.external_signature_status}
                        />
                      ) : null}
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-3">
                    <Link
                      href={
                        contractIssuance
                          ? `/documentos/emitidos/${contractIssuance.id}`
                          : `/documentos/contrato/${contrato.id}`
                      }
                      className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-5 py-3 text-sm font-medium text-white transition-colors hover:bg-blue-700"
                    >
                      <FileCheck2 className="h-4 w-4" />
                      {contractIssuance ? 'Contrato emitido' : 'Ver prévia'}
                    </Link>
                    <Link
                      href={
                        declarationIssuance
                          ? `/documentos/emitidos/${declarationIssuance.id}`
                          : `/documentos/declaracao/${contrato.id}`
                      }
                      className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-5 py-3 text-sm font-medium text-slate-600 transition-colors hover:bg-slate-50"
                    >
                      <GraduationCap className="h-4 w-4" />
                      {declarationIssuance ? 'Declaração emitida' : 'Ver prévia'}
                    </Link>
                  </div>
                </CardContent>
              </Card>
            )
          })}
        </div>
      ) : (
        <Card className="glass-card">
          <CardContent className="py-12 text-center">
            <p className="text-sm text-slate-400">
              Nenhum documento disponível no momento.
            </p>
          </CardContent>
        </Card>
      )}
    </div>
  )
}
