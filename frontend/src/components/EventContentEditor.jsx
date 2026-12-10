const sections = [
  ['tracks', 'Theme and tracks', [['name','Track name'], ['description','Description'], ['imageUrl','Image URL']]],
  ['gallery', 'Media gallery', [['url','Image URL'], ['alt','Image description']]],
  ['contacts', 'Support contacts', [['name','Name'], ['role','Role'], ['email','Email'], ['phone','Phone']]],
  ['rewards', 'Rewards and prizes', [['position','Position'], ['prize','Prize']]],
];

export default function EventContentEditor({ event, onChange }) {
  return <div className="event-panel">
    <h3>Optional event information</h3>
    <p>Filled sections appear on the student’s event page.</p>
    <fieldset className="round-editor">
      <legend>Details and specifications</legend>
      <label>Rules (Markdown)<textarea value={event.rules || ''} rows="3" onChange={e => onChange('rules', e.target.value)} /></label>
      <label>Submission guidelines (Markdown)<textarea value={event.submissionGuidelines || ''} rows="3" onChange={e => onChange('submissionGuidelines', e.target.value)} /></label>
      <label>Theme (Markdown)<textarea value={event.theme || ''} rows="3" onChange={e => onChange('theme', e.target.value)} /></label>
    </fieldset>
    {sections.map(([key, title, fields]) => {
      const rows = event[key] ?? [];
      return <fieldset className="round-editor" key={key}>
        <legend>{title}</legend>
        {rows.map((row, index) => <div className="event-fields" key={index}>
          {fields.map(([name, label]) => <label key={name}>{label}<input maxLength={1000} value={row[name] ?? ''} onChange={e =>
            onChange(key, rows.map((item, i) => i === index ? { ...item, [name]: e.target.value } : item))
          } /></label>)}
          <button type="button" onClick={() => onChange(key, rows.filter((_, i) => i !== index))}>Remove item</button>
        </div>)}
        <button type="button" disabled={rows.length >= 12} onClick={() => onChange(key, [...rows, {}])}>Add item</button>
      </fieldset>;
    })}
    <fieldset className="round-editor">
      <legend>About host</legend>
      { [['name','Host name'], ['description','Host description'], ['logoUrl','Logo URL']].map(([key, label]) =>
        <label key={key}>{label}<input maxLength={1000} value={event.host?.[key] || ''} onChange={e =>
          onChange('host', { ...event.host, [key]: e.target.value })
        } /></label>
      )}
    </fieldset>
  </div>;
}
