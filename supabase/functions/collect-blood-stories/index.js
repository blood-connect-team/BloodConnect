/* global Deno */
import { createClient } from 'npm:@supabase/supabase-js@2.119.0';
import { parseStoryFeed, selectStoryBatch, STORY_FEEDS } from '../_shared/story-feeds.js';

Deno.serve(async (request) => {
  if (request.method !== 'POST') return new Response(null, { status: 405 });
  const url = Deno.env.get('SUPABASE_URL');
  const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !key) return new Response(null, { status: 503 });
  const client = createClient(url, key, { auth: { persistSession: false } });
  const { data: verified, error: verificationError } = await client.rpc('verify_blood_story_worker', {
    p_time: request.headers.get('x-story-time'),
    p_signature: request.headers.get('x-story-signature'),
  });
  if (verificationError || !verified) return new Response(null, { status: 401 });

  const results = await Promise.allSettled(STORY_FEEDS.map(async (feed) => {
    const response = await fetch(feed.url, { signal: AbortSignal.timeout(15000), redirect: 'error' });
    if (!response.ok) throw new Error('Feed unavailable');
    const xml = await response.text();
    if (xml.length > 2_000_000) throw new Error('Feed too large');
    return parseStoryFeed(xml, feed);
  }));
  const succeeded = results.filter((result) => result.status === 'fulfilled');
  if (!succeeded.length) return new Response('Feed collection unavailable', { status: 503 });
  const rows = selectStoryBatch(succeeded.flatMap((result) => result.value));
  const { data, error } = await client.rpc('ingest_blood_stories', { p_rows: rows });
  if (error) return new Response('Could not save collection', { status: 503 });
  return Response.json({ inserted: data, feedsAvailable: succeeded.length });
});
