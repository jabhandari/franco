// Password hashing and the signed-in password change (FRA-259).
// Salted PBKDF2-SHA512; never log either password.
import { pbkdf2Sync, randomBytes, timingSafeEqual } from 'node:crypto';

export const MIN_PASSWORD_LENGTH = 8;

export function hashPassword(plain, salt = randomBytes(16).toString('hex')) {
  return { salt, hash: pbkdf2Sync(plain, salt, 120000, 64, 'sha512').toString('hex') };
}

/** Constant-time check of a plain password against a users row. */
export function passwordMatches(plain, row) {
  if (!row || typeof plain !== 'string' || typeof row.password_hash !== 'string' || typeof row.password_salt !== 'string') return false;
  const expected = Buffer.from(row.password_hash, 'hex');
  const actual = Buffer.from(hashPassword(plain, row.password_salt).hash, 'hex');
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

/** 400 message for a change request, or null when both fields are usable. */
export function passwordChangeError(input) {
  const current = input?.current_password, next = input?.new_password;
  if (typeof current !== 'string' || !current) return 'Enter your current password.';
  if (typeof next !== 'string' || next.length < MIN_PASSWORD_LENGTH) return `Your new password needs at least ${MIN_PASSWORD_LENGTH} characters.`;
  return null;
}

/**
 * Verifies the current password and stores the new one with a fresh salt, in
 * one transaction. Signs out every other session (the one whose token hash is
 * `keepTokenHash` stays) and voids unused reset links.
 * Status: changed | no_password (Google-created account) | wrong_password | missing.
 */
export async function changePassword(transaction, { userId, keepTokenHash, currentPassword, newPassword }) {
  return transaction(async (q) => {
    const row = (await q('SELECT password_hash,password_salt,password_set FROM users WHERE id=? FOR UPDATE', [userId]))[0];
    if (!row) return { status: 'missing' };
    if (!row.password_set) return { status: 'no_password' };
    if (!passwordMatches(currentPassword, row)) return { status: 'wrong_password' };
    const fresh = hashPassword(newPassword);
    await q('UPDATE users SET password_hash=?,password_salt=?,password_set=TRUE WHERE id=?', [fresh.hash, fresh.salt, userId]);
    const revoked = await q('DELETE FROM sessions WHERE user_id=? AND token_hash<>? RETURNING id', [userId, keepTokenHash]);
    await q("UPDATE email_tokens SET used_at=NOW() WHERE user_id=? AND type='reset' AND used_at IS NULL", [userId]);
    return { status: 'changed', signedOut: revoked.length };
  });
}
