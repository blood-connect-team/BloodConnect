import { useId, useRef, useState } from 'react';

function matches(place, query) {
  const search = query.trim().toLocaleLowerCase();
  return !search || [place.name, place.en, place.ur, place.area].some((value) => value?.toLocaleLowerCase().includes(search));
}

export function PlaceSearch({ id, value, onChange, onSelect, places, ...inputProps }) {
  const listId = useId();
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const list = useRef(null);
  const results = places.filter((place) => matches(place, value));
  const choose = (place) => {
    onSelect(place);
    setOpen(false);
    setActive(-1);
  };
  const keyDown = (event) => {
    if (event.key === 'Escape') { setOpen(false); setActive(-1); }
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      if (!results.length) return;
      event.preventDefault();
      setOpen(true);
      const next = Math.max(0, Math.min(results.length - 1, active + (event.key === 'ArrowDown' ? 1 : -1)));
      setActive(next);
      list.current?.children[next]?.scrollIntoView?.({ block: 'nearest' });
    }
    if (event.key === 'Enter' && open && active >= 0 && results[active]) {
      event.preventDefault();
      choose(results[active]);
    }
  };
  return <div className="relative" onBlur={(event) => {
    if (!event.currentTarget.contains(event.relatedTarget)) { setOpen(false); setActive(-1); }
  }}>
    <input {...inputProps} id={id} value={value} role="combobox" aria-autocomplete="list"
      aria-expanded={open} aria-controls={open ? listId : undefined}
      aria-activedescendant={open && active >= 0 ? listId + '-' + active : undefined}
      onFocus={() => setOpen(true)} onClick={() => setOpen(true)} onKeyDown={keyDown}
      onChange={(event) => { onChange(event.target.value); setOpen(true); setActive(-1); }} />
    {open && <div ref={list} id={listId} role="listbox" aria-label="Place suggestions"
      className="absolute z-20 mt-1 max-h-56 w-full overflow-y-auto rounded-xl border border-gray-200 bg-white shadow-lg">
      {results.length ? results.map((place, index) => <div key={place.id} id={listId + '-' + index}
        role="option" aria-selected={active === index} onMouseDown={(event) => event.preventDefault()}
        onClick={() => choose(place)} className={'cursor-pointer px-3 py-2 text-sm ' + (active === index ? 'bg-red-100' : 'hover:bg-red-50')}>
        {place.name}{place.area ? ' · ' + place.area : ''}
      </div>) : <p className="px-3 py-2 text-sm text-gray-600">No suggestions found. You can enter a name manually.</p>}
    </div>}
  </div>;
}
