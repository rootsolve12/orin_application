import type { CertificateAccent, CertificateKind } from '@/lib/database.types'

export const CERT_KIND_LABEL: Record<CertificateKind, string> = {
  winner: 'Certificate of achievement',
  merit: 'Certificate of merit',
  participation: 'Certificate of participation',
}

export const ACCENTS: Record<CertificateAccent, { label: string; color: string; border: string }> = {
  gold: { label: 'Gold', color: '#A86B0C', border: '#E9DFC2' },
  iris: { label: 'Iris', color: '#5B4BDB', border: '#DAD6F5' },
  teal: { label: 'Teal', color: '#0F766E', border: '#CDE6E2' },
  ink: { label: 'Ink', color: '#1B1830', border: '#D6D4DE' },
}
