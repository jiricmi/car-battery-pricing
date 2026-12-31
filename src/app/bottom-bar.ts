// The tab bar or a page's dock: whichever is on screen, its height is kept in
// --bottom-bar-height, for toasts and scrolling to stay above it.
const observer = new ResizeObserver(() => {
  const bars = [...document.querySelectorAll<HTMLElement>("[data-bottom-bar]")];
  const height = Math.max(0, ...bars.map((bar) => bar.offsetHeight));
  document.documentElement.style.setProperty("--bottom-bar-height", `${height}px`);
});

/** Marks `element` as a bar pinned to the bottom. Hiding or removing it is noticed too. */
export function bottomBar<E extends HTMLElement>(element: E): E {
  element.dataset.bottomBar = "";
  observer.observe(element);
  return element;
}
