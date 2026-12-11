import React, { useEffect, useState } from 'react';
import { Mail, Phone, Trophy, Clock } from 'lucide-react';
import { Markdown, EmptyState, Skeleton } from './ui';
import { getRoundsWithFallback } from '../firebase/firestore';

const TABS = ['Rounds', 'Theme & Tracks', 'Details', 'Gallery', 'Contacts', 'Rewards', 'About Host'];
const fmt = (d) => (d ? new Date(d).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : null);
const card = { background: 'var(--surface)', border: '1px solid var(--border-light)', borderRadius: 20, padding: 20 };

export default function EventTabs({ event }) {
  const [tab, setTab] = useState('Rounds');
  const [rounds, setRounds] = useState(null);

  useEffect(() => {
    let alive = true;
    getRoundsWithFallback(event).then((r) => alive && setRounds(r)).catch(() => alive && setRounds([]));
    return () => { alive = false; };
  }, [event]);

  const tracks = Array.isArray(event.themeAndTracks) ? event.themeAndTracks : event.themeAndTracks ? [{ name: 'Theme', description: event.themeAndTracks }] : [];
  const gallery = event.gallery || [];
  const contacts = event.contacts || [];
  const rewards = event.rewards || [];

  const body = {
    'Rounds': rounds === null ? <Skeleton count={3} /> : rounds.length === 0 ? <EmptyState icon={<Clock />} title="No rounds announced" hint="The organizer hasn't published the round schedule yet." /> : (
      <div style={{ display: 'grid', gap: 16 }}>
        {rounds.map((r, i) => (
          <div key={r.id} style={card}>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
              <h3 style={{ margin: 0, fontSize: 18, fontWeight: 800 }}>{r.name}</h3>
              <span style={{ color: 'var(--primary)', fontWeight: 800, fontSize: 12 }}>Round {i + 1}{r.type ? ` · ${r.type}` : ''}</span>
            </div>
            {(r.startDate || r.endDate) && <p style={{ fontSize: 13, color: 'var(--muted-light)', margin: '8px 0' }}>{fmt(r.startDate)} → {fmt(r.endDate)}{r.cutoff ? ` · cutoff ${fmt(r.cutoff)}` : ''}</p>}
            <Markdown>{r.instructions}</Markdown>
          </div>
        ))}
      </div>),
    'Theme & Tracks': tracks.length ? <div style={{ display: 'grid', gap: 16, gridTemplateColumns: 'repeat(auto-fill,minmax(260px,1fr))' }}>
      {tracks.map((t, i) => <div key={i} style={card}><h3 style={{ margin: '0 0 8px', fontSize: 16, fontWeight: 800 }}>{t.name}</h3><Markdown>{t.description}</Markdown></div>)}</div>
      : <EmptyState icon={<Clock />} title="No theme or tracks" hint="This event is open-themed." />,
    'Details': (event.details || event.description) ? <Markdown>{event.details || event.description}</Markdown> : <EmptyState title="No details yet" icon={<Clock />} />,
    'Gallery': gallery.length ? <div style={{ display: 'grid', gap: 12, gridTemplateColumns: 'repeat(auto-fill,minmax(200px,1fr))' }}>
      {gallery.map((g, i) => <img key={i} src={typeof g === 'string' ? g : g.url} alt={`Gallery ${i + 1}`} loading="lazy" style={{ width: '100%', aspectRatio: '4/3', objectFit: 'cover', borderRadius: 16, border: '1px solid var(--border-light)' }} />)}</div>
      : <EmptyState title="No photos yet" icon={<Clock />} />,
    'Contacts': contacts.length ? <div style={{ display: 'grid', gap: 12, gridTemplateColumns: 'repeat(auto-fill,minmax(260px,1fr))' }}>
      {contacts.map((c, i) => (
        <div key={i} style={card}>
          <div style={{ fontWeight: 800 }}>{c.name}</div>
          {c.role && <div style={{ fontSize: 13, color: 'var(--muted-light)' }}>{c.role}</div>}
          {c.email && <a href={`mailto:${c.email}`} style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 8, fontSize: 13, color: 'var(--primary)' }}><Mail size={14} />{c.email}</a>}
          {c.phone && <a href={`tel:${c.phone}`} style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 4, fontSize: 13, color: 'var(--primary)' }}><Phone size={14} />{c.phone}</a>}
        </div>))}</div>
      : <EmptyState title="No contacts listed" icon={<Clock />} />,
    'Rewards': rewards.length ? <div style={{ display: 'grid', gap: 12 }}>
      {rewards.map((r, i) => <div key={i} style={{ ...card, display: 'flex', gap: 16, alignItems: 'center' }}><Trophy color="#F59E0B" /><div><div style={{ fontWeight: 800 }}>{r.title}</div><Markdown>{r.description}</Markdown></div></div>)}</div>
      : <EmptyState title="No rewards listed" icon={<Trophy />} />,
    'About Host': (event.aboutHost || event.aboutText) ? <Markdown>{event.aboutHost || event.aboutText}</Markdown> : <EmptyState title="No host information" icon={<Clock />} />,
  }[tab];

  return (
    <div>
      <div role="tablist" style={{ display: 'flex', gap: 4, overflowX: 'auto', borderBottom: '1px solid var(--border-light)', marginBottom: 24 }}>
        {TABS.map((t) => (
          <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)}
            style={{ padding: '12px 16px', background: 'none', border: 'none', cursor: 'pointer', whiteSpace: 'nowrap', fontWeight: 700, fontSize: 14,
              color: tab === t ? 'var(--primary)' : 'var(--muted-light)', borderBottom: `3px solid ${tab === t ? 'var(--primary)' : 'transparent'}` }}>{t}</button>
        ))}
      </div>
      {body}
    </div>
  );
}
