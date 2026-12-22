export function setIfExists<T extends object, K extends PropertyKey>(obj: T, key: K, value: K extends keyof T ? T[K] : unknown) {
  if (key in obj) (obj as Record<PropertyKey, unknown>)[key] = value;
}
