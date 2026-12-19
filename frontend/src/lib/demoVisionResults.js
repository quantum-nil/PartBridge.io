// Each crop provides a category suggestion. Counts need manual confirmation.
export function summarizeClassifications(classifications, labels) {
  const parts = new Map();
  for (const candidates of classifications) {
    const [best, next] = candidates || [];
    if (!best || best.score < 0.28 || (next && best.score < next.score * 1.15)) continue;
    const label = labels.find((item) => item.prompt === best.label);
    if (!label) continue;
    const confidence = Math.round(best.score * 100);
    const existing = parts.get(label.id);
    if (existing) existing.confidence = Math.max(existing.confidence, confidence);
    else parts.set(label.id, {
      label_id: label.id, name: label.id[0].toUpperCase() + label.id.slice(1),
      mpn: '', material: '', qty: 1, confidence,
    });
  }
  return [...parts.values()].sort((a, b) => b.confidence - a.confidence);
}
