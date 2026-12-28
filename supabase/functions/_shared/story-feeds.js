export const STORY_FEEDS = [
  { publisher: 'WHO', host: 'www.who.int', url: 'https://www.who.int/rss-feeds/news-english.xml' },
  { publisher: 'Dawn', host: 'www.dawn.com', url: 'https://www.dawn.com/feeds/home' },
  { publisher: 'NHS England', host: 'www.england.nhs.uk', url: 'https://www.england.nhs.uk/feed/' },
];

const relevant = /\b(blood (donation|donor|donors|supply|supplies|shortage|stocks|transfusion)|donat(?:e|ing) blood|transfusions?|thalass(?:a?emia)|blood bank)\b/i;
const entities = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", '#39': "'" };

function plain(value) {
  return value.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&(amp|lt|gt|quot|apos|#39);/g, (_, entity) => entities[entity])
    .replace(/\s+/g, ' ').trim();
}

// Parse only RSS item fields. Feed markup is never rendered as HTML.
export function parseStoryFeed(xml, feed) {
  if (typeof xml !== 'string' || xml.length > 2_000_000) return [];
  const items = [...xml.matchAll(/<item(?:\s[^>]*)?>([\s\S]*?)<\/item>/gi)];
  const rows = [];
  for (const [, item] of items) {
    const field = (tag) => plain(item.match(new RegExp('<' + tag + '(?:\\s[^>]*)?>([\\s\\S]*?)</' + tag + '>', 'i'))?.[1] ?? '');
    const title = field('title');
    if (!relevant.test(title) || title.length > 300) continue;
    try {
      const url = new URL(field('link'));
      if (url.protocol !== 'https:' || url.hostname !== feed.host || url.username || url.password || url.port) continue;
      url.search = '';
      url.hash = '';
      if (url.href.length > 1000) continue;
      const date = Date.parse(field('pubDate'));
      rows.push({ url: url.href, title, publisher: feed.publisher, date: Number.isFinite(date) ? date : 0 });
    } catch { /* Skip invalid or off-domain links. */ }
  }
  return rows;
}

export function selectStoryBatch(rows) {
  const unique = new Map();
  for (const row of [...rows].sort((a, b) => b.date - a.date)) {
    if (!unique.has(row.url)) unique.set(row.url, row);
  }
  // The database skips already collected URLs before taking the next 20.
  return [...unique.values()].slice(0, 500).map(({ url, title, publisher }) => ({ url, title, publisher }));
}
