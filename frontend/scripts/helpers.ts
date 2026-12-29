export function setIfExists<T extends object, K extends PropertyKey>(
  obj: T,
  key: K,
  value: K extends keyof T ? T[K] : unknown,
) {
  if (key in obj) (obj as Record<PropertyKey, unknown>)[key] = value;
}

export async function safeJson<T>(response: Response, fallback: T = {} as T): Promise<T> {
  try {
    return (await response.json()) as T;
  } catch {
    return fallback;
  }
}

export function safeJsonParse<T>(raw: unknown, fallback: T): T {
  if (typeof raw !== "string" || !raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}
