/**
 * A browser set to block site data throws the moment storage is touched, and
 * every page fell over with it. There, storage lives in memory: the site
 * plays, and forgets when the tab closes. Imported first (main.tsx).
 */
class MemoryStorage implements Storage {
  private kept = new Map<string, string>();
  get length() {
    return this.kept.size;
  }
  key(n: number) {
    return [...this.kept.keys()][n] ?? null;
  }
  getItem(k: string) {
    return this.kept.get(String(k)) ?? null;
  }
  setItem(k: string, v: string) {
    this.kept.set(String(k), String(v));
  }
  removeItem(k: string) {
    this.kept.delete(String(k));
  }
  clear() {
    this.kept.clear();
  }
}

export function installStorageFallback(target: Window = window): void {
  for (const name of ["localStorage", "sessionStorage"] as const) {
    try {
      void target[name].length;
    } catch {
      Object.defineProperty(target, name, { value: new MemoryStorage(), configurable: true });
    }
  }
}

installStorageFallback();
