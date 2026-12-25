/** "2026-12-24" as a day people say: "24 December". The games' days turn at midnight UTC. */
export function dayName(dateKey: string, language?: string): string {
  return new Date(`${dateKey}T00:00:00Z`).toLocaleDateString(language ?? "en", { day: "numeric", month: "long", timeZone: "UTC" });
}
