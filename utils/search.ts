// Lets "bateria" find "Batería"
function simplify(text: string): string {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
}

/** True if the text contains the query, ignoring case and accents. */
export function matchesSearch(text: string, query: string): boolean {
  return simplify(text).includes(simplify(query));
}
