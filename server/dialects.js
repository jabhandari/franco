import { createHash } from 'node:crypto';
export const DIALECT_VARIANTS = new Set(['france', 'quebec', 'both']);

export async function learnerVariant(query, userId) {
  if (!userId) return 'both';
  return (await query('SELECT dialect_variant FROM learner_profiles WHERE user_id=?', [userId]))[0]?.dialect_variant || 'both';
}

// The variant comes only from the validated profile enum, never request SQL.
// Untagged legacy content is shared. Shared overrides regional tags.
export function dialectPredicate(variant) {
  const selected = variant === 'france' ? "'shared','france'" : variant === 'quebec' ? "'shared','quebec'" : "'shared','france','quebec'";
  return `(NOT EXISTS (SELECT 1 FROM content_tags dt JOIN tags d ON d.id=dt.tag_id WHERE dt.item_id=i.id AND d.slug IN ('shared','france','quebec')) OR EXISTS (SELECT 1 FROM content_tags dt JOIN tags d ON d.id=dt.tag_id WHERE dt.item_id=i.id AND d.slug IN (${selected})))`;
}

export async function variantExposure(query, userId) {
  return query(`SELECT t.slug AS variant, COUNT(DISTINCT a.id)::int AS attempts
    FROM learning_attempts a JOIN content_tags ct ON ct.item_id=a.item_id
    JOIN tags t ON t.id=ct.tag_id
    WHERE a.user_id=? AND t.slug IN ('shared','france','quebec') GROUP BY t.slug`, [userId]);
}

// The slug stored in tags is the normalized form, so the dialect test must
// compare normalized slugs too: a label like 'france-' normalizes to
// 'france' and must not also pick up 'shared' (which would expose a
// France-only item to Quebec learners).
const tagSlug = label => label.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

// Existing tags share the same attachment path as all other content tags.
export async function attachContentTags(query, itemId, tags = []) {
  const labels = tags.some(tag => ['shared', 'france', 'quebec'].includes(tagSlug(tag))) ? tags : [...tags, 'shared'];
  for (const label of labels) {
    const slug = tagSlug(label);
    const id = createHash('sha256').update(`tag:${slug}`).digest('hex');
    await query('INSERT INTO tags(id,slug,label) VALUES(?,?,?) ON CONFLICT(slug) DO NOTHING', [id, slug, label]);
    const savedTag = (await query('SELECT id FROM tags WHERE slug=?', [slug]))[0];
    await query('INSERT INTO content_tags(item_id,tag_id) VALUES(?,?) ON CONFLICT DO NOTHING', [itemId, savedTag.id]);
  }
}
