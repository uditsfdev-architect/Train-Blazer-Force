/** In-memory candidate sessions for legacy PortalAuthAPI (login-only; no GET dashboard in Apex). */

const sessions = new Map();

export function saveLegacySession(sessionToken, { candidate, expiresAt }) {
  if (!sessionToken) return;
  const expiresMs = Date.parse(expiresAt);
  sessions.set(sessionToken, {
    candidate,
    expiresAt: Number.isFinite(expiresMs)
      ? expiresMs
      : Date.now() + 8 * 3600 * 1000,
  });
}

export function getLegacySession(sessionToken) {
  if (!sessionToken) return null;
  const row = sessions.get(sessionToken);
  if (!row) return null;
  if (Date.now() > row.expiresAt) {
    sessions.delete(sessionToken);
    return null;
  }
  return row;
}

export function clearLegacySession(sessionToken) {
  if (sessionToken) sessions.delete(sessionToken);
}

export function resetLegacySessionsForTests() {
  sessions.clear();
}