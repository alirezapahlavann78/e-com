const PUBLIC_API = process.env.NEXT_PUBLIC_API_URL ?? "/api";
const INTERNAL_API = process.env.API_INTERNAL_URL ?? "http://127.0.0.1:4000/api";

/** Absolute URL for server-side fetching; relative for the browser. */
function baseUrl(): string {
  if (PUBLIC_API.startsWith("http")) return PUBLIC_API;
  return typeof window === "undefined" ? INTERNAL_API : PUBLIC_API;
}

type NextFetchInit = RequestInit & { next?: { revalidate: number; tags?: string[] } };

/** Public catalog reads are safe to cache for a minute; anything else stays fresh. */
const CACHEABLE = /^\/(catalog|pages|reviews\/product|posts)/;

export async function api<T>(path: string, init?: NextFetchInit): Promise<T> {
  const method = (init?.method ?? "GET").toUpperCase();
  const hasAuth = Boolean((init?.headers as Record<string, string> | undefined)?.Authorization);
  const cacheable = method === "GET" && !hasAuth && CACHEABLE.test(path);
  const response = await fetch(`${baseUrl()}${path}`, {
    ...init,
    ...(cacheable ? { next: { revalidate: 60, ...(init?.next ?? {}) } } : { cache: "no-store" as RequestCache }),
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
  });
  if (!response.ok) throw new Error(`API ${response.status}: ${await response.text()}`);
  return (await response.json()) as T;
}
