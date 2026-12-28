import { useCallback, useEffect, useState } from 'react';
import { ArrowUpRight, BookOpen, Droplet } from 'lucide-react';
import { useAsyncResource } from '../../app/hooks/useAsyncResource';
import { getFeaturedBloodStories } from '../../services/bloodStories';

const intervalMs = 8000;
const motionQuery = '(prefers-reduced-motion: reduce)';

function StoryVisual({ story }) {
  const [failed, setFailed] = useState(false);
  if (story.image && !failed) return <div className="relative min-h-40 bg-[#F7F3F0] md:min-h-48">
    <img src={story.image} alt={story.imageAlt} referrerPolicy="no-referrer"
      onError={() => setFailed(true)} className="absolute inset-0 h-full w-full object-cover" />
  </div>;
  return <div aria-hidden="true" className="flex min-h-24 items-center justify-center gap-2 bg-[#B91C1C] text-white md:min-h-48">
    <span className="grid h-16 w-16 place-items-center rounded-full border border-white/30 bg-white/10"><Droplet size={34} strokeWidth={1.5} /></span>
    <BookOpen size={26} strokeWidth={1.5} />
  </div>;
}

function StoryCard({ story, index, count }) {
  return <article aria-roledescription="slide" aria-label={`${index + 1} of ${count}`}
    className="grid min-w-0 grid-cols-1 overflow-hidden rounded-3xl border border-[#E5D7D2] bg-white shadow-sm md:grid-cols-[1fr_3fr]">
    <StoryVisual story={story} />
    <div className="min-w-0 p-5 sm:p-6">
      <p className="text-xs font-bold uppercase tracking-wide text-red-700">{story.category}</p>
      <h3 className="mt-2 text-xl font-bold text-[#450A0A]">{story.title}</h3>
      <p className="mt-2 text-sm leading-6 text-gray-700">{story.summary}</p>
      <a href={story.url} target="_blank" rel="noopener noreferrer"
        className="mt-3 inline-flex min-h-11 items-center gap-1 font-bold text-red-700 underline">
        Read at {story.publisher} <ArrowUpRight size={16} aria-hidden="true" /><span className="sr-only"> (opens in a new tab)</span>
      </a>
    </div>
  </article>;
}

export function BloodStories() {
  const load = useCallback(() => getFeaturedBloodStories(), []);
  const { data, status, error, refresh } = useAsyncResource('featured-blood-stories', load);
  return <section aria-labelledby="blood-stories-title" className="border-t border-[#E5E2DF] bg-[#F7F3F0] px-4 py-8 sm:px-8 sm:py-10">
    <div className="mx-auto max-w-6xl">
      <h2 id="blood-stories-title" className="mb-4 text-2xl font-extrabold text-[#450A0A]">Blood Stories &amp; Awareness</h2>
      {status === 'loading' ? <p>Loading stories…</p> : error ? <p role="alert">{error} <button type="button" onClick={refresh}>Retry</button></p>
        : !data?.length ? <p>No featured stories right now.</p> : <StoryCarousel stories={data} />}
    </div>
  </section>;
}

export function StoryCarousel({ stories }) {
  const [index, setIndex] = useState(0);
  const [reducedMotion, setReducedMotion] = useState(() => Boolean(window.matchMedia?.(motionQuery).matches));
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const story = stories[index % stories.length];

  useEffect(() => {
    if (!window.matchMedia) return;
    const media = window.matchMedia(motionQuery);
    const onChange = () => setReducedMotion(media.matches);
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    if (reducedMotion || hovered || focused) return;
    const timer = window.setInterval(() => setIndex((current) => (current + 1) % stories.length), intervalMs);
    return () => window.clearInterval(timer);
  }, [reducedMotion, hovered, focused, stories.length]);

  return <div aria-roledescription="carousel"
    onPointerEnter={(event) => { if (event.pointerType === 'mouse') setHovered(true); }}
    onPointerLeave={() => setHovered(false)}
    onFocus={(event) => {
      if (!event.currentTarget.contains(event.relatedTarget)) setFocused(true);
    }} onBlur={(event) => {
      if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false);
    }}>
      {reducedMotion
        ? <div className="grid gap-4">{stories.map((entry, position) => <StoryCard key={entry.url} story={entry} index={position} count={stories.length} />)}</div>
        : <><div aria-live="off"><StoryCard key={story.url} story={story} index={index % stories.length} count={stories.length} /></div>
          <p className="mt-3 text-sm text-gray-600">Story {index % stories.length + 1} of {stories.length}</p></>}
  </div>;
}
