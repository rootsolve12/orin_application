import { ArrowLeft, Camera, CameraOff, CheckCircle2, Info, XCircle } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router'
import { PageHeader } from '@/components/PageHeader'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input, Label } from '@/components/ui/input'
import { useEvent } from '@/features/events/api'
import { useCheckIn } from '@/features/organizer/api'
import { parseCheckinCode } from '@/features/organizer/checkin'
import { formatDateTime } from '@/lib/dates'

type Result = { tone: 'ok' | 'info' | 'error'; title: string; detail?: string }

export function CheckInScanner() {
  const { eventId } = useParams()
  const event = useEvent(eventId)
  const checkIn = useCheckIn()
  const videoRef = useRef<HTMLVideoElement>(null)
  const [scanning, setScanning] = useState(false)
  const [result, setResult] = useState<Result | null>(null)
  const [manual, setManual] = useState('')
  const [count, setCount] = useState(0)
  const lastCode = useRef<{ code: string; at: number } | null>(null)

  async function handle(text: string) {
    const id = parseCheckinCode(text)
    if (!id) {
      setResult({ tone: 'error', title: 'That’s not an Orin check-in pass' })
      return
    }
    // The camera reads the same code many times a second; handle each pass once every few seconds.
    const now = Date.now()
    if (lastCode.current && lastCode.current.code === id && now - lastCode.current.at < 4000) return
    lastCode.current = { code: id, at: now }
    try {
      const r = await checkIn.mutateAsync(id)
      if (!r) throw new Error('That pass isn’t valid')
      if (r.already) {
        setResult({ tone: 'info', title: `${r.full_name} is already checked in`, detail: `Since ${formatDateTime(r.checked_in_at)}` })
      } else {
        setCount((c) => c + 1)
        setResult({ tone: 'ok', title: `Welcome, ${r.full_name}!`, detail: r.team_name ? `Team ${r.team_name}` : undefined })
      }
    } catch (e) {
      setResult({ tone: 'error', title: e instanceof Error ? e.message : 'Check-in failed' })
    }
  }

  useEffect(() => {
    if (!scanning || !videoRef.current) return
    let stop: (() => void) | undefined
    let cancelled = false
    void (async () => {
      try {
        const { BrowserQRCodeReader } = await import('@zxing/browser')
        const reader = new BrowserQRCodeReader()
        const controls = await reader.decodeFromVideoDevice(undefined, videoRef.current!, (res) => {
          if (res) void handle(res.getText())
        })
        if (cancelled) controls.stop()
        else stop = () => controls.stop()
      } catch {
        setScanning(false)
        setResult({ tone: 'error', title: 'Couldn’t open the camera', detail: 'Allow camera access, or type the code below.' })
      }
    })()
    return () => {
      cancelled = true
      stop?.()
    }
    // handle is stable enough for the camera callback; re-running would restart the camera.
  }, [scanning]) // oxlint-disable-line react-hooks/exhaustive-deps

  const Icon = result?.tone === 'ok' ? CheckCircle2 : result?.tone === 'info' ? Info : XCircle
  const tone =
    result?.tone === 'ok'
      ? 'border-success/40 bg-success-soft text-success'
      : result?.tone === 'info'
        ? 'border-info/40 bg-info-soft text-info'
        : 'border-danger/40 bg-danger-soft text-danger'

  return (
    <>
      <Link to={`/organizer/events/${eventId}`} className="flex w-fit items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> Command center
      </Link>
      <PageHeader title="Check-in" description={event.data?.title} />
      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <Card className="flex flex-col items-center gap-4 p-5">
          <div className="relative aspect-square w-full max-w-md overflow-hidden rounded-lg bg-black">
            <video ref={videoRef} className="size-full object-cover" muted playsInline />
            {!scanning && (
              <div className="absolute inset-0 flex items-center justify-center text-sm text-white/70">Camera is off</div>
            )}
          </div>
          <Button onClick={() => setScanning(!scanning)} variant={scanning ? 'secondary' : 'primary'}>
            {scanning ? <CameraOff /> : <Camera />} {scanning ? 'Stop camera' : 'Start camera'}
          </Button>
        </Card>
        <div className="flex flex-col gap-4">
          <div role="status" aria-live="polite">
            {result && (
              <div className={`flex items-start gap-3 rounded-lg border p-4 ${tone}`}>
                <Icon className="mt-0.5 size-5 shrink-0" />
                <div>
                  <p className="font-semibold">{result.title}</p>
                  {result.detail && <p className="text-sm">{result.detail}</p>}
                </div>
              </div>
            )}
          </div>
          <Card className="p-5">
            <p className="text-sm text-muted-foreground">Checked in this session</p>
            <p className="text-3xl font-semibold">{count}</p>
          </Card>
          <Card className="p-5">
            <form
              className="flex flex-col gap-2"
              onSubmit={(e) => {
                e.preventDefault()
                lastCode.current = null
                void handle(manual)
                setManual('')
              }}
            >
              <Label htmlFor="manual">Can’t scan? Enter the pass code</Label>
              <Input id="manual" value={manual} onChange={(e) => setManual(e.target.value)} className="font-mono text-xs" />
              <Button type="submit" variant="secondary" size="sm" className="self-start" disabled={!manual.trim()}>
                Check in
              </Button>
            </form>
          </Card>
        </div>
      </div>
    </>
  )
}
