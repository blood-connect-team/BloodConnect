import test from 'node:test';
import assert from 'node:assert/strict';
import { parseStoryFeed, selectStoryBatch, STORY_FEEDS } from '../../supabase/functions/_shared/story-feeds.js';

test('RSS collection filters unrelated and off-domain items and strips tracking', () => {
  const feed = STORY_FEEDS[1];
  const xml = '<rss><item><title>Blood donation &amp; care</title><link>https://www.dawn.com/news/1?utm=x</link><pubDate>Mon, 01 Jun 2026 00:00:00 GMT</pubDate></item>'
    + '<item><title>Blood shortage</title><link>https://evil.test/news</link></item>'
    + '<item><title>Sports</title><link>https://www.dawn.com/news/2</link></item></rss>';
  const rows = parseStoryFeed(xml, feed);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].title, 'Blood donation & care');
  assert.equal(rows[0].url, 'https://www.dawn.com/news/1');
  assert.equal(selectStoryBatch([...rows, ...rows]).length, 1);
});
