import React, { useState } from 'react';

export default function SpeakerAnnouncements({ announcements }: {
  announcements: { id: string; text: string; priority?: boolean }[];
}) {
  const [handled, setHandled] = useState<Record<string, string>>({});
  const [custom, setCustom] = useState('');
  const entries = custom.trim()
    ? [...announcements, { id: 'custom', text: custom.trim(), priority: false }]
    : announcements;
  return <section>
    <h2 className="font-bold">Assistant speaker</h2>
    {entries.filter(entry => handled[entry.id] !== entry.text).map(entry => {
      const dismiss = () => setHandled(previous => ({ ...previous, [entry.id]: entry.text }));
      return <div key={entry.id} className="my-2 rounded border border-slate-400 p-2 text-sm">
        <p className="text-xs font-semibold">{entry.priority || entry.id.startsWith('call-') ? 'Prioritaire' : 'Facultatif'}</p>
        <p>{entry.text}</p>
        <div className="mt-2 flex gap-3">
          <button className="underline" type="button" onClick={dismiss}>Annoncée</button>
          <button className="underline" type="button" onClick={dismiss}>Ignorer</button>
        </div>
      </div>;
    })}
    <label className="block text-sm">Annonce personnalisée
      <textarea value={custom} onChange={event => setCustom(event.target.value)} maxLength={800} className="block w-full rounded border border-slate-400 bg-transparent p-2" />
    </label>
  </section>;
}
