import { useCallback, useState } from 'react';
import toast from 'react-hot-toast';
import { useAsyncResource } from '../../app/hooks/useAsyncResource';
import { listBloodStoryQueue, reviewBloodStory } from '../../services/bloodStories';

const filters = ['pending', 'featured', 'archived', 'rejected'];
const fieldClass = 'w-full rounded-xl border border-[#D8CDCA] bg-white p-3 text-[#450A0A]';

function StoryReview({ story, featured, onSave, onClose, busy }) {
  const [draft, setDraft] = useState({
    title: story.title || story.source_title,
    summary: story.summary || `Read ${story.publisher}’s report for more context on blood donation and transfusion needs.`,
    category: story.category || 'Blood awareness', image_url: story.image_url || '',
    image_alt: story.image_alt || '', image_rights_confirmed: story.image_rights_confirmed || false,
  });
  const [replacement, setReplacement] = useState('');
  const change = (field, value) => setDraft((previous) => ({ ...previous, [field]: value }));
  const needsReplacement = story.status !== 'featured' && featured.length >= 6;
  return <form className="grid gap-3 rounded-2xl border border-[#E5D7D2] bg-[#F7F3F0] p-4" onSubmit={(event) => {
    event.preventDefault();
    onSave(story.id, 'feature', draft, replacement);
  }}>
    <label>Headline<input className={fieldClass} required maxLength={200} value={draft.title} onChange={(e) => change('title', e.target.value)} /></label>
    <label>Original summary<textarea className={fieldClass} required maxLength={1000} rows={4} value={draft.summary} onChange={(e) => change('summary', e.target.value)} /></label>
    <label>Category<input className={fieldClass} required maxLength={80} value={draft.category} onChange={(e) => change('category', e.target.value)} /></label>
    <label>Image URL (optional)<input className={fieldClass} type="url" pattern="https://.+" value={draft.image_url} onChange={(e) => change('image_url', e.target.value)} /></label>
    {draft.image_url && <>
      <label>Image description<input className={fieldClass} required maxLength={200} value={draft.image_alt} onChange={(e) => change('image_alt', e.target.value)} /></label>
      <label className="flex items-center gap-2"><input type="checkbox" required checked={draft.image_rights_confirmed}
        onChange={(e) => change('image_rights_confirmed', e.target.checked)} /> I verified permission to reuse this image.</label>
    </>}
    {needsReplacement && <label>Replace featured story
      <select className={fieldClass} required value={replacement} onChange={(e) => setReplacement(e.target.value)}>
        <option value="">Choose a story to replace</option>
        {featured.map((item) => <option key={item.id} value={item.id}>{item.position}. {item.title}</option>)}
      </select>
    </label>}
    <div className="flex flex-wrap gap-3">
      <button disabled={busy} className="min-h-11 rounded-xl bg-red-700 px-4 font-bold text-white">{story.status === 'featured' ? 'Save changes' : 'Feature story'}</button>
      <button type="button" onClick={onClose} className="min-h-11 px-4 font-bold text-red-700">Cancel</button>
    </div>
  </form>;
}

export function BloodStoryEditor() {
  const [filter, setFilter] = useState('pending');
  const [offset, setOffset] = useState(0);
  const [selected, setSelected] = useState(null);
  const [busy, setBusy] = useState(false);
  const load = useCallback(() => listBloodStoryQueue(filter, offset), [filter, offset]);
  const loadFeatured = useCallback(() => listBloodStoryQueue('featured'), []);
  const queue = useAsyncResource('stories-' + filter + '-' + offset, load);
  const featured = useAsyncResource('featured-stories-admin', loadFeatured);
  const save = async (id, action, draft, replacement) => {
    if (busy) return;
    if (replacement && !window.confirm('Replace the selected featured story? The previous story will be archived.')) return;
    setBusy(true);
    try {
      await reviewBloodStory(id, action, draft, replacement);
      toast.success('Story updated.');
      setSelected(null);
      queue.refresh();
      featured.refresh();
    } catch (error) { toast.error(error.message); }
    finally { setBusy(false); }
  };
  const chooseFilter = (value) => { setFilter(value); setOffset(0); setSelected(null); };
  return <section className="grid gap-5">
    <div><h1 className="text-2xl font-extrabold text-[#450A0A]">Blood Stories</h1>
      <p className="text-sm text-gray-600">Review collected headlines and keep up to six stories featured on Home.</p></div>
    <div className="admin-filters" aria-label="Story status">
      {filters.map((item) => <button key={item} type="button" aria-pressed={filter === item} onClick={() => chooseFilter(item)}>{item}</button>)}
    </div>
    {featured.error && <p role="alert">{featured.error} <button onClick={featured.refresh}>Retry featured</button></p>}
    {queue.error ? <p role="alert">{queue.error} <button onClick={queue.refresh}>Retry</button></p>
      : queue.status === 'loading' ? <p>Loading story queue…</p>
        : !queue.data?.length ? <p>No stories in this view.</p>
          : queue.data.map((story) => <article key={story.id} className="grid gap-3 rounded-2xl border border-[#E5D7D2] bg-white p-4">
            <p className="text-xs font-bold uppercase text-red-700">{story.publisher} · {story.status}{story.position ? ' · Slot ' + story.position : ''}</p>
            <h2 className="text-lg font-bold text-[#450A0A]">{story.title || story.source_title}</h2>
            {story.summary && <p>{story.summary}</p>}
            <a href={story.source_url} target="_blank" rel="noopener noreferrer" className="font-bold text-red-700 underline">Read source</a>
            {selected === story.id ? <StoryReview key={story.id} story={story} featured={featured.data ?? []}
              busy={busy || !featured.data} onSave={save} onClose={() => setSelected(null)} />
              : <div className="flex flex-wrap gap-3">
                <button type="button" disabled={busy || !featured.data} onClick={() => setSelected(story.id)} className="min-h-11 font-bold text-red-700">Review</button>
                {story.status !== 'rejected' && <button type="button" disabled={busy} onClick={() => save(story.id, 'reject')} className="min-h-11 font-bold text-red-700">Reject</button>}
                {story.status === 'featured' && <button type="button" disabled={busy} onClick={() => save(story.id, 'archive')} className="min-h-11 font-bold text-red-700">Remove from Home</button>}
              </div>}
          </article>)}
    <div className="flex gap-4">
      <button type="button" disabled={!offset} onClick={() => { setOffset(Math.max(0, offset - 50)); setSelected(null); }}>Previous page</button>
      <button type="button" disabled={queue.data?.length !== 50} onClick={() => { setOffset(offset + 50); setSelected(null); }}>Next page</button>
    </div>
  </section>;
}
