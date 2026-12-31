// Lucide icons (spec #157) as inline SVG in the text colour. Only those listed here are bundled.
import "./icon.css";
import arrowLeft from "lucide-static/icons/arrow-left.svg?raw";
import calendarDays from "lucide-static/icons/calendar-days.svg?raw";
import check from "lucide-static/icons/check.svg?raw";
import chevronRight from "lucide-static/icons/chevron-right.svg?raw";
import circleAlert from "lucide-static/icons/circle-alert.svg?raw";
import circleDashed from "lucide-static/icons/circle-dashed.svg?raw";
import evCharger from "lucide-static/icons/ev-charger.svg?raw";
import history from "lucide-static/icons/history.svg?raw";
import house from "lucide-static/icons/house.svg?raw";
import scanText from "lucide-static/icons/scan-text.svg?raw";
import settings2 from "lucide-static/icons/settings-2.svg?raw";
import tag from "lucide-static/icons/tag.svg?raw";
import triangleAlert from "lucide-static/icons/triangle-alert.svg?raw";
import zap from "lucide-static/icons/zap.svg?raw";

const ICONS = {
  "arrow-left": arrowLeft,
  "calendar-days": calendarDays,
  check,
  "chevron-right": chevronRight,
  "circle-alert": circleAlert,
  "circle-dashed": circleDashed,
  "ev-charger": evCharger,
  history,
  house,
  "scan-text": scanText,
  "settings-2": settings2,
  tag,
  "triangle-alert": triangleAlert,
  zap,
};

export type IconName = keyof typeof ICONS;

/** Decorative, so hidden from screen readers: always next to a text or in a labelled button. */
export function icon(name: IconName, size: 24 | 20 | 16 = 24): SVGSVGElement {
  const template = document.createElement("template");
  template.innerHTML = ICONS[name];
  const svg = template.content.querySelector("svg")!;
  svg.setAttribute("class", "icon");
  svg.setAttribute("width", String(size));
  svg.setAttribute("height", String(size));
  svg.setAttribute("aria-hidden", "true");
  return svg;
}
