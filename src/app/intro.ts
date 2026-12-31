// The charging intro (docs/spec.md §5.6): over the already drawn Zápis two
// lights trace N, it fills from 0 to 100 % and grows into the green display.
// Layers moved by transform and opacity; only the lights and the number
// repaint, each a small area. Whether it plays is decided in the core.
import "./intro.css";
import { writeLastIntro } from "../adapters/intro-day.ts";
import { localDate, playsIntro, type LastIntro } from "../core/index.ts";
import type { AppController } from "./controller.ts";
import { h } from "./dom.ts";

/** Half the outline of the launcher icon's N; turned by 180° it is the other half. On the icon's 108 × 108 canvas. */
const HALF = "M32 78V30H46L62.5 56H57L66 70.14V30H76";
const N = `${HALF}V78H62L45.5 52H51L42 37.86V78Z`;
/** The N's box on that canvas. */
const BOX = { x: 32, y: 30, width: 44, height: 48 };
/** The length of a light's bright head, a share of its half of the outline. */
const HEAD = 0.085;
/** A wave 1.6 high, a period 19.6 long, with the charge under it. */
const CHARGE = `M0 1.6q4.9 -3.2 9.8 0${"t9.8 0".repeat(9)}V56H0Z`;
const SPARKS = [[4, 9], [9, 31], [13, 18], [17, 44], [22, 6], [26, 26], [30, 38], [35, 14], [39, 48], [43, 23]]
  .map(([x, y]) => `M${x} ${y}h.9v2.6h-.9z`)
  .join("");

/** Px per unit of the canvas. */
const SCALE = 288 / 108;
/** The N is full and starts growing; the rest of the 1.95 s is the growth. */
const CHARGED_MS = 1280;
const GROWTH_MS = 670;
const IN_OUT = "cubic-bezier(0.65, 0, 0.35, 1)";

let overlay: HTMLElement | null = null;

/**
 * Plays the intro if it should at this start. Call right after the first
 * render, before the browser paints it: until the intro is stored as
 * played, only the background shows, like the system splash.
 */
export function startIntro(app: AppController, lastPlayed: LastIntro): void {
  const { now } = app.context();
  const display = document.querySelector<HTMLElement>('.display[data-kind="home"]');
  const plays = playsIntro({
    now,
    lastPlayed,
    doc: app.status.kind === "ok" ? app.doc : null,
    onHome: display !== null,
    animations: !matchMedia("(prefers-reduced-motion: reduce)").matches,
  });
  if (!plays || !display) return;

  const intro = h("div", { class: "intro", "aria-hidden": "true" }, h("div", { class: "intro__cover" }));
  // Prevented, so the tap doesn't become a click on what is underneath.
  const skip = (event: Event): void => {
    event.preventDefault();
    skipIntro();
  };
  intro.addEventListener("touchstart", skip, { passive: false });
  intro.addEventListener("mousedown", skip);
  document.body.append(intro);
  overlay = intro;

  void writeLastIntro(localDate(now)).then(({ ok }) => {
    if (overlay !== intro) return;
    if (ok) charge(intro, display);
    else skipIntro();
  });
}

/** Ends the intro at once. Returns false when it isn't playing. */
export function skipIntro(): boolean {
  if (!overlay) return false;
  for (const animation of overlay.getAnimations({ subtree: true })) animation.cancel();
  overlay.remove();
  overlay = null;
  return true;
}

/** 0 to 1.28 s: the lights, then the charge with its percentage. */
function charge(intro: HTMLElement, display: HTMLElement): void {
  const room = h("div", { class: "intro__room" });
  intro.firstElementChild!.append(room);

  const halves = ["", "rotate(180 54 54)"].map((transform) => ({
    transform,
    lines: [light("intro__glow", "0 2"), light("intro__line", "0 2")],
    heads: [light("intro__glow intro__glow--head", `${HEAD} 2`, HEAD), light("intro__head", `${HEAD} 2`, HEAD)],
  }));
  const outline = svg(
    "svg",
    { class: "intro__outline", viewBox: "0 0 108 108" },
    ...halves.map((half) => svg("g", { transform: half.transform }, ...half.lines, ...half.heads)),
  );

  const wave = svg("svg", { class: "intro__wave", viewBox: "0 0 98 56" }, svg("path", { d: CHARGE }));
  const sparks = svg("svg", { class: "intro__sparks", viewBox: "0 0 48 80" }, svg("path", { d: SPARKS }));
  const level = h("div", { class: "intro__level" }, wave, sparks);
  const shape = h("div", { class: "intro__shape" }, level);
  shape.style.clipPath = `path("${N}")`;
  const mark = h("div", { class: "intro__mark" }, shape, outline);
  const percent = h("div", { class: "intro__percent" }, "0 %");
  intro.append(mark, percent);

  animate(room, { opacity: [0, 0.25] }, 400, 1130, IN_OUT);
  animate(room, [{ opacity: 0.25 }, { opacity: 1 }], 1130, 1200);
  animate(room, [{ opacity: 1 }, { opacity: 0.25 }], 1200, 1500);

  for (const line of halves.flatMap((half) => half.lines)) {
    animate(line, { strokeDasharray: ["0 2", "1 2"] }, 50, 600, IN_OUT);
  }
  for (const head of halves.flatMap((half) => half.heads)) {
    // From just before the start of the outline to its end.
    animate(head, { strokeDashoffset: [HEAD, HEAD - 1] }, 50, 600, IN_OUT);
    animate(head, { opacity: [1, 0] }, 530, 600);
  }

  const filling = animate(level, { transform: ["translateY(79.5px)", "translateY(27.5px)"] }, 400, 1150, IN_OUT);
  animate(wave, { transform: ["translateX(0)", "translateX(-39.2px)"] }, 400, 1185);
  animate(sparks, { transform: ["translateY(0)", "translateY(-28px)"] }, 400, 1200);
  animate(sparks, { opacity: [1, 0] }, 1130, 1200);
  const scales = [1, 1.09, 1].map((pop) => ({ transform: `scale(${SCALE * pop})`, easing: pop === 1 ? "ease-out" : "ease-in" }));
  animate(mark, scales, 1130, CHARGED_MS);

  animate(percent, { opacity: [0, 1] }, 350, 500);
  const last = animate(percent, [{ opacity: 1 }, { opacity: 0 }], 1200, CHARGED_MS);
  last.addEventListener("finish", () => {
    if (overlay === intro) grow(intro, display, mark);
  });

  const count = (): void => {
    if (overlay !== intro || last.playState === "finished") return;
    const text = `${Math.round((filling.effect?.getComputedTiming().progress ?? 0) * 100)} %`;
    if (percent.textContent !== text) percent.textContent = text;
    requestAnimationFrame(count);
  };
  count();
}

/** 1.28 to 1.95 s: the N's box opens into the display, both in the same green, and dissolves in it. */
function grow(intro: HTMLElement, display: HTMLElement, mark: HTMLElement): void {
  // Measured only now: the system bars' insets may have moved it since the start.
  const to = display.getBoundingClientRect();
  const canvas = mark.getBoundingClientRect();
  const from = {
    x: canvas.x + BOX.x * SCALE,
    y: canvas.y + BOX.y * SCALE,
    width: BOX.width * SCALE,
    height: BOX.height * SCALE,
  };
  const fill = h("div", { class: "intro__fill" });
  const block = h(
    "div",
    { class: "intro__display" },
    fill,
    svg("svg", { class: "intro__n", viewBox: Object.values(BOX).join(" "), preserveAspectRatio: "none" }, svg("path", { d: N })),
  );
  Object.assign(block.style, { left: `${to.x}px`, top: `${to.y}px`, width: `${to.width}px`, height: `${to.height}px` });
  intro.append(block);
  mark.remove();

  const start = `translate(${from.x - to.x}px, ${from.y - to.y}px) scale(${from.width / to.width}, ${from.height / to.height})`;
  animate(block, { transform: [start, "none"] }, 0, 440, IN_OUT);
  animate(fill, [{ opacity: 0 }, { opacity: 0, offset: 0.1 }, { opacity: 1, offset: 0.75 }, { opacity: 1 }], 0, 440, IN_OUT);
  animate(
    intro.querySelector(".intro__cover")!,
    [{ opacity: 1 }, { opacity: 1, offset: 0.35 }, { opacity: 0 }],
    0,
    440,
    IN_OUT,
  );
  animate(block, { opacity: [1, 0] }, 420, 620);
  // The end of the timeline.
  animate(intro, { opacity: [1, 1] }, 0, GROWTH_MS).addEventListener("finish", () => {
    if (overlay === intro) skipIntro();
  });
}

/** Between two moments in ms; holds its last frame, what is before the first one is in intro.css. */
function animate(
  element: Element,
  keyframes: Keyframe[] | PropertyIndexedKeyframes,
  from: number,
  to: number,
  easing = "linear",
): Animation {
  return element.animate(keyframes, { delay: from, duration: to - from, easing, fill: "forwards" });
}

function light(className: string, dashes: string, offset = 0): SVGElement {
  return svg("path", {
    class: className,
    d: HALF,
    pathLength: "1",
    "stroke-dasharray": dashes,
    "stroke-dashoffset": String(offset),
  });
}

function svg(tag: string, attributes: Record<string, string>, ...children: SVGElement[]): SVGElement {
  const element = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value);
  element.append(...children);
  return element;
}
