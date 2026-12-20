export {};

declare global {
  interface Window {
    Maia3?: new (config: Record<string, unknown>) => unknown;
    maia3LoadError?: Error;
  }
}
