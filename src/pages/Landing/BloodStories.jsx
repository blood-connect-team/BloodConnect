import { useEffect, useState } from 'react';
import { ArrowUpRight, BookOpen, ChevronLeft, ChevronRight, Droplet, Pause, Play } from 'lucide-react';
import { bloodStories } from './storyContent';

const intervalMs = 8000;
const motionQuery = '(prefers-reduced-motion: reduce)';

export function BloodStories() {
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(() => !window.matchMedia?.(motionQuery).matches);
  const [interacting, setInteracting] = useState(false);
  const story = bloodStories[index];

  useEffect(() => {
    if (!window.matchMedia) return;
    const media = window.matchMedia(motionQuery);
    const onChange = () => { if (media.matches) setPlaying(false); };
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    if (!playing || interacting) return;
    const timer = window.setInterval(() => setIndex((current) => (current + 1) % bloodStories.length), intervalMs);
    return () => window.clearInterval(timer);
  }, [playing, interacting]);

  const move = (direction) => {
    setPlaying(false);
    setIndex((current) => (current + direction + bloodStories.length) % bloodStories.length);
  };

  return <section aria-labelledby="blood-stories-title" aria-roledescription="carousel"
    className="border-t border-[#E5E2DF] bg-[#F7F3F0] px-4 py-8 sm:px-8 sm:py-10"
    onMouseEnter={() => setInteracting(true)} onMouseLeave={() => setInteracting(false)}
    onFocus={(event) => {
      if (!event.currentTarget.contains(event.relatedTarget)) setPlaying(false);
    }}>
    <div className="mx-auto max-w-6xl">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div><p className="text-xs font-bold uppercase tracking-wider text-red-700">BloodConnect awareness</p>
          <h2 id="blood-stories-title" className="mt-1 text-2xl font-extrabold text-[#450A0A]">Blood Stories &amp; Awareness</h2></div>
        <div className="flex items-center gap-2">
          <button type="button" aria-label="Previous story" onClick={() => move(-1)} className="story-control"><ChevronLeft size={19} /></button>
          <button type="button" aria-label={playing ? 'Pause slideshow' : 'Play slideshow'} onClick={() => setPlaying(!playing)} className="story-control">
            {playing ? <Pause size={17} /> : <Play size={17} />}
          </button>
          <button type="button" aria-label="Next story" onClick={() => move(1)} className="story-control"><ChevronRight size={19} /></button>
        </div>
      </div>
      <article aria-roledescription="slide" aria-label={`${index + 1} of ${bloodStories.length}`}
        aria-live={playing && !interacting ? 'off' : 'polite'}
        className="grid min-w-0 grid-cols-1 overflow-hidden rounded-3xl border border-[#E5D7D2] bg-white shadow-sm md:grid-cols-[1fr_3fr]">
        <div aria-hidden="true" className="flex min-h-24 items-center justify-center gap-2 bg-[#B91C1C] text-white md:min-h-48">
          <span className="grid h-16 w-16 place-items-center rounded-full border border-white/30 bg-white/10"><Droplet size={34} strokeWidth={1.5} /></span>
          <BookOpen size={26} strokeWidth={1.5} />
        </div>
        <div className="min-w-0 p-5 sm:p-6">
          <p className="text-xs font-bold uppercase tracking-wide text-red-700">{story.category}</p>
          <h3 className="mt-2 text-xl font-bold text-[#450A0A]">{story.title}</h3>
          <p className="mt-2 text-sm leading-6 text-gray-700">{story.summary}</p>
          <a href={story.url} target="_blank" rel="noopener noreferrer"
            className="mt-3 inline-flex min-h-11 items-center gap-1 font-bold text-red-700 underline">
            Read at {story.publisher} <ArrowUpRight size={16} aria-hidden="true" /><span className="sr-only"> (opens in a new tab)</span>
          </a>
        </div>
      </article>
      <p className="mt-3 text-sm text-gray-600">Story {index + 1} of {bloodStories.length}</p>
    </div>
  </section>;
}
