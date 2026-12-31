// Tiny DOM helpers shared by the shell and the screens.

export type Attributes = Record<string, string | boolean | undefined>;
export type Child = Node | string | null | undefined | false;

/** Creates an element: `h("button", { class: "primary" }, "Uložit")`. */
export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attributes: Attributes = {},
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);
  for (const [name, value] of Object.entries(attributes)) {
    if (value === undefined || value === false) continue;
    element.setAttribute(name, value === true ? "" : value);
  }
  for (const child of children) {
    if (child === null || child === undefined || child === false) continue;
    element.append(child);
  }
  return element;
}
