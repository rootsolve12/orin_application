const PREFIX = 'orin:checkin:'
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** Reads a check-in pass. Accepts the QR payload or a bare registration id typed by hand. */
export function parseCheckinCode(text: string): string | null {
  const raw = text.trim()
  const id = raw.toLowerCase().startsWith(PREFIX) ? raw.slice(PREFIX.length) : raw
  return UUID.test(id) ? id.toLowerCase() : null
}
