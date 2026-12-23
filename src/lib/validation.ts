// Pure input validation, unit-tested in validation.test.ts.
// The database enforces the same rules (see supabase/schema.sql); this gives users instant feedback.

export const USERNAME_RE = /^[a-z0-9_]{3,20}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function normalizeUsername(raw: string): string {
  return raw.trim().replace(/^@/, '').toLowerCase();
}

export function validateUsername(raw: string): string | null {
  const u = normalizeUsername(raw);
  if (u.length < 3) return 'Username must be at least 3 characters.';
  if (u.length > 20) return 'Username must be 20 characters or fewer.';
  if (!USERNAME_RE.test(u)) return 'Use only letters, numbers and underscores.';
  return null;
}

export function validateEmail(raw: string): string | null {
  const e = raw.trim();
  if (!e) return 'Enter your email address.';
  if (!EMAIL_RE.test(e)) return 'Enter a valid email address.';
  return null;
}

export function validatePassword(pw: string): string | null {
  if (pw.length < 8) return 'Password must be at least 8 characters.';
  if (pw.length > 72) return 'Password must be 72 characters or fewer.';
  if (!/[A-Za-z]/.test(pw) || !/[0-9]/.test(pw)) return 'Include at least one letter and one number.';
  return null;
}

export function validateDisplayName(raw: string): string | null {
  const n = raw.trim();
  if (!n) return 'Enter your name.';
  if (n.length > 40) return 'Name must be 40 characters or fewer.';
  return null;
}

export function validateBio(raw: string): string | null {
  return raw.length > 160 ? 'Bio must be 160 characters or fewer.' : null;
}

export function validateMessageBody(raw: string): string | null {
  const t = raw.trim();
  if (!t) return 'Message is empty.';
  if (t.length > 4000) return 'Message is too long (4000 characters max).';
  return null;
}

/** Strip characters that have meaning inside PostgREST filter strings / LIKE patterns before searching. */
export function sanitizeQuery(q: string): string {
  return q.trim().replace(/^@/, '').replace(/[,()%*\\]/g, '').slice(0, 30);
}
