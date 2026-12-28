import { supabase } from '../lib/supabase';
import { unwrap } from './errors';

export async function getFeaturedBloodStories() {
  return unwrap(await supabase.rpc('get_featured_blood_stories'), 'Could not load blood stories.') ?? [];
}

export async function listBloodStoryQueue(status, offset = 0) {
  return unwrap(await supabase.rpc('list_blood_story_queue', { p_status: status, p_offset: offset }),
    'Could not load the story queue.') ?? [];
}

export async function reviewBloodStory(id, action, draft = {}, replaceId = null) {
  return unwrap(await supabase.rpc('review_blood_story', {
    p_id: id, p_action: action, p_title: draft.title?.trim() || null,
    p_summary: draft.summary?.trim() || null, p_category: draft.category?.trim() || null,
    p_image_url: draft.image_url?.trim() || null, p_image_alt: draft.image_alt?.trim() || null,
    p_rights: Boolean(draft.image_rights_confirmed), p_replace: replaceId || null,
  }), 'Could not update the story.');
}
