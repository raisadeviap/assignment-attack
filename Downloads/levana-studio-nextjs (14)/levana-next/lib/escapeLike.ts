/**
 * Escape LIKE/ILIKE wildcards so user-controlled text is matched literally.
 * Without this, an email such as "o%@test.id" would match "owner@test.id".
 */
export function escapeLike(value: string): string {
  return String(value || "").replace(/[\\%_]/g, (c) => `\\${c}`);
}
