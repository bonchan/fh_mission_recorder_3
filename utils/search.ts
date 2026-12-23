/** With fewer characters almost everything matches. */
export const MIN_SEARCH_LENGTH = 2;

/** What to search for, or an empty text while too little is typed. */
export function toSearch(query: string): string {
  const search = query.trim();
  return search.length >= MIN_SEARCH_LENGTH ? search : '';
}

// Lets "bateria" find "Batería"
function simplify(text: string): string {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
}

/** True if the text contains the query, ignoring case and accents. */
export function matchesSearch(text: string, query: string): boolean {
  return simplify(text).includes(simplify(query));
}
