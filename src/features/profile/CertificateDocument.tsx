import { Award } from 'lucide-react'
import { QRCodeSVG } from 'qrcode.react'
import { OrinMark } from '@/components/Logo'
import type { CertificateDetails, CertificateStyle } from '@/lib/database.types'
import { ACCENTS, CERT_KIND_LABEL } from './certificate'
import { formatRange } from '@/lib/dates'


/** The certificate itself, as the atlas draws it. Prints on one landscape page. */
export function CertificateDocument({ cert, verifyUrl, style }: { cert: CertificateDetails; verifyUrl: string; style?: CertificateStyle | null }) {
  const accent = ACCENTS[style?.accent ?? 'gold']
  const signatory = style?.signatory_name || cert.issuer
  const dates = formatRange(cert.starts_at, cert.ends_at)
  return (
    <div className="certificate-print rounded-xl bg-[#FDFBF4] p-4 text-[#1B1830] shadow-[var(--shadow-2)] [color-scheme:light]">
      <div className="flex aspect-[1.414] min-h-[420px] flex-col border px-[6%] py-[5%]" style={{ borderColor: accent.border }}>
        <div className="flex items-center justify-between">
          <span className="flex items-center gap-2 text-lg font-semibold tracking-[-0.02em]">
            <OrinMark className="size-6" /> orin
          </span>
          <span className="font-mono text-xs text-[#6B6780]">{cert.verification_code}</span>
        </div>
        <div className="my-auto text-center">
          <p className="text-xs font-semibold tracking-[0.14em] uppercase" style={{ color: accent.color }}>
            {CERT_KIND_LABEL[cert.kind]} · {cert.title}
          </p>
          <p className="mt-3 font-serif text-[clamp(36px,6vw,64px)] leading-tight">{cert.recipient}</p>
          <p className="mx-auto mt-3 max-w-xl text-[15px] leading-relaxed text-[#3D3A52]">
            is awarded <b>{cert.title}</b> at <b>{cert.event_title}</b>.
          </p>
          <p className="mt-2 text-sm text-[#6B6780]">{[cert.college, dates].filter(Boolean).join(' · ')}</p>
          {style?.note && <p className="mx-auto mt-3 max-w-md text-sm italic text-[#3D3A52]">{style.note}</p>}
        </div>
        <div className="flex items-end justify-between gap-4">
          <div className="min-w-[160px]">
            {signatory && <p className="border-b border-[#CFC7B0] pb-0.5 font-serif text-2xl italic">{signatory}</p>}
            <p className="mt-1 text-xs text-[#6B6780]">
              {style?.signatory_name ? (style.signatory_title ?? 'Authorised signatory') : cert.issuer ? 'Issued by' : 'Issued through Orin'}
            </p>
          </div>
          <div className="grid size-20 place-items-center rounded-full border-2" style={{ borderColor: accent.color, color: accent.color }}>
            <Award className="size-9" aria-hidden />
          </div>
          <div className="flex flex-col items-end gap-1">
            <QRCodeSVG value={verifyUrl} size={72} bgColor="transparent" fgColor="#1B1830" />
            <p className="text-xs text-[#6B6780]">Scan to verify</p>
          </div>
        </div>
      </div>
    </div>
  )
}
