import React, { useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { BrowserQRCodeReader } from '@zxing/browser';
import { getEventRegistration, checkInParticipant } from '../firebase/firestore';

/** Scans a pass QR (webcam or phone camera) and marks the registration checked in. */
export default function QrScanner({ eventId, onCheckedIn }) {
  const video = useRef(null);
  const [active, setActive] = useState(false);
  const [last, setLast] = useState('');

  useEffect(() => {
    if (!active) return undefined;
    const reader = new BrowserQRCodeReader();
    let controls; let busy = false;
    reader.decodeFromVideoDevice(undefined, video.current, async (result) => {
      if (!result || busy) return;
      busy = true;
      try {
        const [prefix, kind, evId, uid] = result.getText().split(':');
        if (prefix !== 'orin' || kind !== 'checkin') throw new Error('Not an Orin pass');
        if (evId !== eventId) throw new Error('Pass is for a different event');
        const reg = await getEventRegistration(eventId, uid);
        if (!reg || String(reg.status).toLowerCase() !== 'approved') throw new Error('Registration is not approved');
        if (reg.checkedIn) throw new Error('Already checked in');
        await checkInParticipant(eventId, uid);
        setLast(reg.formData?.name || uid);
        toast.success(`Checked in ${reg.formData?.name || uid}`);
        onCheckedIn?.();
      } catch (e) { toast.error(e.message); }
      setTimeout(() => { busy = false; }, 2000);
    }).then((c) => { controls = c; }).catch(() => { toast.error('Camera unavailable — check permissions'); setActive(false); });
    return () => controls?.stop();
  }, [active, eventId, onCheckedIn]);

  return (
    <div style={{ display: 'grid', gap: 12, maxWidth: 420 }}>
      {active && <video ref={video} muted playsInline style={{ width: '100%', borderRadius: 16, background: '#000' }} />}
      <button style={{ padding: '10px 16px', borderRadius: 12, border: 'none', background: 'var(--primary)', color: '#fff', fontWeight: 700, cursor: 'pointer' }} onClick={() => setActive(!active)}>{active ? 'Stop scanning' : 'Start camera scan'}</button>
      {last && <div style={{ color: '#059669', fontWeight: 700 }}>Last: {last} ✓</div>}
    </div>
  );
}
