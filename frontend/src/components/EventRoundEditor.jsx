import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';

const types = ['Submission', 'Quiz', 'Interview', 'Workshop', 'Presentation', 'Other'];

export default function EventRoundEditor({ rounds, onChange }) {
  const update = (index, key, value) => onChange(rounds.map((round, i) =>
    i === index ? { ...round, [key]: value } : round
  ));
  const move = (index, offset) => {
    const next = [...rounds];
    const target = index + offset;
    [next[index], next[target]] = [next[target], next[index]];
    onChange(next);
  };

  return <section className="event-panel">
    <h3>Competition rounds</h3>
    <p>Add at least one round to publish. Students see these rounds in the order shown here.</p>
    {rounds.map((round, index) => <fieldset key={round.id} className="round-editor">
      <legend>Round {index + 1}</legend>
      <div className="event-fields">
        <label>Name<input value={round.name} maxLength={100} onChange={e => update(index, 'name', e.target.value)} /></label>
        <label>Type<select value={round.type} onChange={e => update(index, 'type', e.target.value)}>{types.map(type => <option key={type}>{type}</option>)}</select></label>
        <label>Starts<input type="datetime-local" value={round.startsAt} onChange={e => update(index, 'startsAt', e.target.value)} /></label>
        <label>Deadline<input type="datetime-local" value={round.endsAt} onChange={e => update(index, 'endsAt', e.target.value)} /></label>
        <label>Cutoff count<input type="number" min="1" value={round.cutoffCount} onChange={e => update(index, 'cutoffCount', e.target.value)} /></label>
        {['Quiz', 'Interview'].includes(round.type) && <label>Action link<input type="url" value={round.actionUrl} onChange={e => update(index, 'actionUrl', e.target.value)} /></label>}
      </div>
      <label>Instructions (Markdown)<textarea rows="3" value={round.instructions} maxLength={5000} onChange={e => update(index, 'instructions', e.target.value)} /></label>
      <div className="event-actions">
        <button type="button" disabled={index === 0} onClick={() => move(index, -1)} aria-label="Move round up"><ArrowUp size={16} /></button>
        <button type="button" disabled={index === rounds.length - 1} onClick={() => move(index, 1)} aria-label="Move round down"><ArrowDown size={16} /></button>
        <button type="button" onClick={() => onChange(rounds.filter((_, i) => i !== index))}><Trash2 size={16} /> Remove</button>
      </div>
    </fieldset>)}
    <button type="button" disabled={rounds.length >= 20} onClick={() => onChange([...rounds, {
      id: crypto.randomUUID(), name: '', type: 'Submission', startsAt: '', endsAt: '', cutoffCount: '', instructions: '', actionUrl: '',
    }])}><Plus size={16} /> Add round</button>
  </section>;
}
