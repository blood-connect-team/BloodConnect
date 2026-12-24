// Provider acceptance does not guarantee device delivery. Ambiguous sends are not retried.
export async function drainPushQueue(client, send) {
  const rpc = async (name, args) => {
    const { data, error } = await client.rpc(name, args);
    if (error) throw new Error('Push queue operation failed.');
    return data;
  };
  const ids = await rpc('list_blood_push_work');
  const counts = { accepted: 0, failed: 0 };
  for (const id of ids ?? []) {
    const job = await rpc('claim_blood_push', { p_id: id });
    if (!job) continue;
    let accepted = false;
    let gone = false;
    try {
      await send({ endpoint: job.endpoint, keys: job.keys }, JSON.stringify({ id: job.eventId }));
      accepted = true;
    } catch (error) {
      gone = error.statusCode === 404 || error.statusCode === 410;
    }
    await rpc('finish_blood_push', { p_id: id, p_token: job.token, p_accepted: accepted, p_gone: gone });
    counts[accepted ? 'accepted' : 'failed']++;
  }
  return counts;
}
