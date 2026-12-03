const publicApp = 'https://milnera2.github.io/trip-story-app/waystory/';

// On a local dev server the links open this same app, so invites and stories can be tested end to end.
// Anywhere else they point at the published site.
function base(): string {
  if (typeof window !== 'undefined' && /^(localhost|127\.0\.0\.1)$/.test(window.location.hostname)) return `${window.location.origin}/`;
  return publicApp;
}

export function tripLink(kind: 's' | 'join', token: string): string {
  return new URL(`${kind}/${encodeURIComponent(token)}`, base()).href;
}
