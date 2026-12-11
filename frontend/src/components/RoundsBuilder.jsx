import React, { useEffect, useState } from 'react';
import { ArrowUp, ArrowDown, Trash2, Plus } from 'lucide-react';
import toast from 'react-hot-toast';
import { getEventRounds, saveEventRound, deleteEventRound, reorderEventRounds } from '../firebase/firestore';
import { Skeleton, EmptyState, btn } from './ui';

const TYPES = ['Registration', 'Screening', 'Assessment', 'Submission', 'Review', 'Interview', 'Final', 'Results'];
const input = { width: '100%', padding: 10, borderRadius: 10, border: '1px solid var(--border-light)', background: 'var(--bg-light)', color: 'var(--text-light)', fontSize: 14, boxSizing: 'border-box' };

/** Free-form rounds editor writing to events/{id}/rounds. Organizer adds/reorders/removes rounds freely. */
export default function RoundsBuilder({ eventId }) {
  const [rounds, setRounds] = useState(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => { getEventRounds(eventId).then(setRounds).catch(() => setRounds([])); }, [eventId]);

  const patch = (i, p) => setRounds((rs) => rs.map((r, j) => (j === i ? { ...r, ...p } : r)));
  const move = (i, d) => setRounds((rs) => { const n = [...rs]; const j = i + d; if (j < 0 || j >= n.length) return rs; [n[i], n[j]] = [n[j], n[i]]; return n; });
  const add = () => setRounds((rs) => [...rs, { id: null, tmp: Math.random(), name: '', type: 'Submission', startDate: '', endDate: '', cutoff: '', instructions: '' }]);
  const remove = async (i) => {
    const r = rounds[i];
    if (r.id) await deleteEventRound(eventId, r.id);
    setRounds((rs) => rs.filter((_, j) => j !== i));
  };

  const save = async () => {
    if (rounds.some((r) => !r.name.trim())) return toast.error('Every round needs a name');
    if (rounds.some((r) => r.startDate && r.endDate && new Date(r.endDate) < new Date(r.startDate))) return toast.error('A round ends before it starts');
    setSaving(true);
    try {
      const ids = [];
      for (let i = 0; i < rounds.length; i++) {
        const { tmp: _t, ...r } = rounds[i];
        ids.push(await saveEventRound(eventId, { ...r, order: i }));
      }
      await reorderEventRounds(eventId, ids);
      setRounds(await getEventRounds(eventId));
      toast.success('Rounds saved');
    } catch (e) { toast.error(e.message); } finally { setSaving(false); }
  };

  if (!rounds) return <Skeleton count={2} height={120} />;
  return (
    <div style={{ display: 'grid', gap: 16 }}>
      {rounds.length === 0 && <EmptyState title="No rounds yet" hint="Add as many rounds as your event needs — there's no fixed pipeline." />}
      {rounds.map((r, i) => (
        <div key={r.id || r.tmp} style={{ background: 'var(--surface)', border: '1px solid var(--border-light)', borderRadius: 16, padding: 16, display: 'grid', gap: 12 }}>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <strong style={{ color: 'var(--primary)' }}>#{i + 1}</strong>
            <input aria-label="Round name" placeholder="Round name" value={r.name} onChange={(e) => patch(i, { name: e.target.value })} style={input} />
            <select aria-label="Round type" value={r.type} onChange={(e) => patch(i, { type: e.target.value })} style={{ ...input, width: 160 }}>{TYPES.map((t) => <option key={t}>{t}</option>)}</select>
            <button aria-label="Move up" onClick={() => move(i, -1)} style={btn()}><ArrowUp size={14} /></button>
            <button aria-label="Move down" onClick={() => move(i, 1)} style={btn()}><ArrowDown size={14} /></button>
            <button aria-label="Remove round" onClick={() => remove(i)} style={btn()}><Trash2 size={14} color="#DC2626" /></button>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(180px,1fr))', gap: 12 }}>
            {[['startDate', 'Starts'], ['endDate', 'Ends'], ['cutoff', 'Cutoff']].map(([k, l]) => (
              <label key={k} style={{ fontSize: 12, fontWeight: 700, color: 'var(--muted-light)' }}>{l}
                <input type="datetime-local" value={r[k] || ''} onChange={(e) => patch(i, { [k]: e.target.value })} style={{ ...input, marginTop: 4 }} /></label>))}
          </div>
          <textarea aria-label="Instructions" placeholder="Instructions (Markdown supported)" value={r.instructions || ''} onChange={(e) => patch(i, { instructions: e.target.value })} style={{ ...input, minHeight: 80 }} />
        </div>
      ))}
      <div style={{ display: 'flex', gap: 12 }}>
        <button onClick={add} style={btn()}><Plus size={14} /> Add round</button>
        <button onClick={save} disabled={saving} style={btn('primary')}>{saving ? 'Saving…' : 'Save rounds'}</button>
      </div>
    </div>
  );
}
