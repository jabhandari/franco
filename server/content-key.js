import { createHash } from 'node:crypto';

export async function authenticateContentKey(query, supplied, scope) {
  if (typeof supplied !== 'string' || !supplied) return null;
  const hash = createHash('sha256').update(supplied).digest('hex');
  const rows = await query('SELECT id,name,scopes FROM content_api_keys WHERE key_hash=? AND revoked_at IS NULL', [hash]);
  const key = rows[0];
  return key?.scopes?.includes(scope) ? { keyId: key.id, name: key.name, scopes: key.scopes } : null;
}
