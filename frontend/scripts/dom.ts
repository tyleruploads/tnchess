export function getSafeElementById<T extends HTMLElement = HTMLElement>(
  id: string,
  parent: Document | HTMLElement = document,
): T {
  const el = parent instanceof Document ? parent.getElementById(id) : parent.querySelector<T>(`#${CSS.escape(id)}`);
  if (!el) throw new Error(`Missing DOM Element with id="${id}"`);
  return el as T;
}

export function safeQuerySelector<T extends HTMLElement = HTMLElement>(
  query: string,
  parent: Document | HTMLElement = document,
): T {
  const el = parent.querySelector(query);
  if (!el) throw new Error(`The following query selector does not correspond to an element in the DOM: "${query}"`);
  return el as T;
}

export function safeQuerySelectorAll<T extends HTMLElement = HTMLElement>(
  query: string,
  parent: Document | HTMLElement = document,
): NodeListOf<T> {
  const els = parent.querySelectorAll<T>(query);
  if (els.length === 0)
    throw new Error(`The following query selector does not correspond to any elements in the DOM: "${query}"`);
  return els;
}

export type TypedEvent<T extends HTMLElement, E extends Event = MouseEvent> = E & { currentTarget: T };
