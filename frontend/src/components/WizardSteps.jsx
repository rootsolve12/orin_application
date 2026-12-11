import React from 'react';
import { Plus, Trash2, ArrowUp, ArrowDown } from 'lucide-react';
import { btn } from './ui';
import { z } from 'zod';

const input = { width: '100%', padding: 10, borderRadius: 10, border: '1px solid var(--border-light)', background: 'white', color: 'var(--text-light)', fontSize: 14, boxSizing: 'border-box' };
const box = { background: 'white', borderRadius: 16, padding: 20, border: '1px solid var(--border-light)', display: 'grid', gap: 12 };
const TYPES = ['Registration', 'Screening', 'Assessment', 'Submission', 'Review', 'Interview', 'Final', 'Results'];

export const wizardSchema = z.object({
  title: z.string().trim().min(3, 'Title must be at least 3 characters'),
  date: z.string().min(1, 'Start date is required'),
  wizardRounds: z.array(z.object({ name: z.string().trim().min(1, 'Every round needs a name') })),
  contacts: z.array(z.object({ email: z.string().email('Contact email is invalid').or(z.literal('')) })),
});

/** Generic repeatable list with explicit Add another + remove per row */
function Repeater({ items, onChange, blank, addLabel, children, reorder }) {
  const set = (i, p) => onChange(items.map((x, j) => (j === i ? { ...x, ...p } : x)));
  const move = (i, d) => { const n = [...items]; const j = i + d; if (j < 0 || j >= n.length) return; [n[i], n[j]] = [n[j], n[i]]; onChange(n); };
  return (
    <div style={{ display: 'grid', gap: 12 }}>
      {items.map((it, i) => (
        <div key={i} style={box}>
          {children(it, (p) => set(i, p), i)}
          <div style={{ display: 'flex', gap: 8 }}>
            {reorder && <><button type="button" aria-label="Move up" style={btn()} onClick={() => move(i, -1)}><ArrowUp size={14} /></button><button type="button" aria-label="Move down" style={btn()} onClick={() => move(i, 1)}><ArrowDown size={14} /></button></>}
            <button type="button" aria-label="Remove" style={btn()} onClick={() => onChange(items.filter((_, j) => j !== i))}><Trash2 size={14} color="#DC2626" /></button>
          </div>
        </div>
      ))}
      <div><button type="button" style={btn()} onClick={() => onChange([...items, blank])}><Plus size={14} /> {addLabel}</button></div>
    </div>
  );
}

export function StepHeader({ title, hint, optional, onSkip }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, flexWrap: 'wrap' }}>
      <div><h3 style={{ margin: 0, fontSize: 20, fontWeight: 800 }}>{title}</h3><p style={{ margin: '4px 0 0', color: 'var(--muted-light)', fontSize: 13 }}>{hint}</p></div>
      {optional && <button type="button" style={btn()} onClick={onSkip}>Skip this step</button>}
    </div>
  );
}

export function WizardStep({ id, form, setForm, skip }) {
  const upd = (k) => (v) => setForm((f) => ({ ...f, [k]: v }));
  const lbl = { fontSize: 12, fontWeight: 700, color: 'var(--muted-light)' };
  switch (id) {
    case 'rounds': return (<div style={{ display: 'grid', gap: 16 }}>
      <StepHeader title="Rounds" hint="Add, reorder and remove rounds freely. There is no fixed pipeline." />
      <Repeater reorder items={form.wizardRounds} onChange={upd('wizardRounds')} addLabel="Add another round" blank={{ name: '', type: 'Submission', startDate: '', endDate: '', cutoff: '', instructions: '' }}>
        {(r, set, i) => (<>
          <div style={{ display: 'flex', gap: 8 }}><strong style={{ color: 'var(--primary)' }}>#{i + 1}</strong>
            <input aria-label="Round name" placeholder="Round name" value={r.name} onChange={(e) => set({ name: e.target.value })} style={input} />
            <select aria-label="Round type" value={r.type} onChange={(e) => set({ type: e.target.value })} style={{ ...input, width: 150 }}>{TYPES.map((t) => <option key={t}>{t}</option>)}</select></div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(170px,1fr))', gap: 8 }}>
            {[['startDate', 'Starts'], ['endDate', 'Ends'], ['cutoff', 'Cutoff']].map(([k, l]) => <label key={k} style={lbl}>{l}<input type="datetime-local" value={r[k]} onChange={(e) => set({ [k]: e.target.value })} style={{ ...input, marginTop: 4 }} /></label>)}</div>
          <textarea aria-label="Round instructions" placeholder="Instructions (Markdown supported)" value={r.instructions} onChange={(e) => set({ instructions: e.target.value })} style={{ ...input, minHeight: 70 }} /></>)}
      </Repeater></div>);
    case 'tracks': return (<div style={{ display: 'grid', gap: 16 }}>
      <StepHeader optional onSkip={skip} title="Theme & Tracks" hint="Describe the theme and any tracks participants can pick." />
      <Repeater items={form.themeAndTracks} onChange={upd('themeAndTracks')} addLabel="Add another track" blank={{ name: '', description: '' }}>
        {(t, set) => (<><input aria-label="Track name" placeholder="Track name" value={t.name} onChange={(e) => set({ name: e.target.value })} style={input} />
          <textarea aria-label="Track description" placeholder="Description (Markdown)" value={t.description} onChange={(e) => set({ description: e.target.value })} style={{ ...input, minHeight: 60 }} /></>)}
      </Repeater></div>);
    case 'details': return (<div style={{ display: 'grid', gap: 16 }}>
      <StepHeader optional onSkip={skip} title="Details" hint="Rules, schedule, format — Markdown supported." />
      <textarea aria-label="Event details" value={form.details} onChange={(e) => upd('details')(e.target.value)} style={{ ...input, minHeight: 220 }} /></div>);
    case 'gallery': return (<div style={{ display: 'grid', gap: 16 }}>
      <StepHeader optional onSkip={skip} title="Gallery" hint="Add image URLs from past editions." />
      <Repeater items={form.gallery} onChange={upd('gallery')} addLabel="Add another image" blank={{ url: '' }}>
        {(g, set) => (<><input aria-label="Image URL" placeholder="https://…" value={g.url} onChange={(e) => set({ url: e.target.value })} style={input} />{g.url && <img src={g.url} alt="" style={{ maxHeight: 120, borderRadius: 10, objectFit: 'cover' }} />}</>)}
      </Repeater></div>);
    case 'contacts': return (<div style={{ display: 'grid', gap: 16 }}>
      <StepHeader optional onSkip={skip} title="Contacts" hint="Who should participants reach out to?" />
      <Repeater items={form.contacts} onChange={upd('contacts')} addLabel="Add another contact" blank={{ name: '', role: '', email: '', phone: '' }}>
        {(c, set) => (<div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(170px,1fr))', gap: 8 }}>
          {[['name', 'Name'], ['role', 'Role'], ['email', 'Email'], ['phone', 'Phone']].map(([k, p]) => <input key={k} aria-label={p} placeholder={p} value={c[k]} onChange={(e) => set({ [k]: e.target.value })} style={input} />)}</div>)}
      </Repeater></div>);
    case 'rewards': return (<div style={{ display: 'grid', gap: 16 }}>
      <StepHeader optional onSkip={skip} title="Rewards" hint="Prizes, certificates, perks." />
      <Repeater items={form.rewards} onChange={upd('rewards')} addLabel="Add another reward" blank={{ title: '', description: '' }}>
        {(r, set) => (<><input aria-label="Reward title" placeholder="e.g. 1st place — ₹25,000" value={r.title} onChange={(e) => set({ title: e.target.value })} style={input} />
          <textarea aria-label="Reward description" placeholder="Description (Markdown)" value={r.description} onChange={(e) => set({ description: e.target.value })} style={{ ...input, minHeight: 50 }} /></>)}
      </Repeater></div>);
    case 'host': return (<div style={{ display: 'grid', gap: 16 }}>
      <StepHeader optional onSkip={skip} title="About the host" hint="Tell participants who is organizing." />
      <textarea aria-label="About host" value={form.aboutHost} onChange={(e) => upd('aboutHost')(e.target.value)} style={{ ...input, minHeight: 160 }} /></div>);
    default: return null;
  }
}
