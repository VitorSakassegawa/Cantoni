import { getExternalSignatureStatusLabel, getExternalSignatureStatusTone } from '@/lib/document-issuances'

export default function ExternalSignatureStatusBadge({
  status,
}: {
  status?: string | null
}) {
  return (
    <span
      className={`inline-flex rounded-full border px-3 py-1 text-xs font-medium ${getExternalSignatureStatusTone(status)}`}
    >
      {getExternalSignatureStatusLabel(status)}
    </span>
  )
}
