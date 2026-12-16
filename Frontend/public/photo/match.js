// Unit-length cosine similarity. Only compare rows present in the current catalogue.
function descriptor(data) {
  let norm = 0;
  for (const v of data) norm += v * v;
  return { data, norm: Math.sqrt(norm) };
}
function photoKey(id, url) {
  let hash = 2166136261;
  for (let i = 0; i < url.length; i++) hash = Math.imul(hash ^ url.charCodeAt(i), 16777619);
  return id + ":" + hash;
}
function rankPhotos(queries, items) {
  const scores = [];
  for (const { id, vector } of items) {
    let best = 0;
    for (const q of queries) {
      let dot = 0;
      for (let i = 0; i < q.data.length; i++) dot += q.data[i] * vector.data[i];
      best = Math.max(best, dot / (q.norm * vector.norm) || 0);
    }
    scores.push({ id, score: best });
  }
  scores.sort((a, b) => b.score - a.score);
  const first = scores[0]?.score || 0;
  const lead = first - (scores[1]?.score || 0);
  if (first < 0.86 || (first < 0.92 && lead < 0.045)) return [];
  return scores.filter((x) => x.score >= Math.max(0.86, first - 0.025)).slice(0, 3);
}
