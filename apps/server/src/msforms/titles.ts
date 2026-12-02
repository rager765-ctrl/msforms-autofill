/** Normalise a question title so the API text and the on-page text compare equal. */
export function normTitle(s: string): string {
  return s
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/ /g, ' ')
    .replace(/^\s*\d+\s*[.)]\s*/, '') // leading "3."
    .replace(/\s*\*\s*$/, '') // trailing required star
    .replace(/\(\s*required\s*\)\s*$/i, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

export function slug(s: string): string {
  return normTitle(s).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'q';
}
