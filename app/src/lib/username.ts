/** What someone types, as the name it can be: "José Luis" is jose_luis. The server has the last word (convex/lib/usernames.ts). */
export function asUsername(typed: string): string {
  return typed
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[\s.-]+/g, "_")
    .replace(/[^a-z0-9_]/g, "")
    .slice(0, 24);
}
