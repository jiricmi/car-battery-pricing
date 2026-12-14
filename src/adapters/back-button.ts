import { App } from "@capacitor/app";
import { Capacitor } from "@capacitor/core";

/**
 * Routes the Android back button to `handler`. In a desktop browser
 * (`npm run dev`) the Escape key stands in for it.
 */
export function onBackButton(handler: () => void): void {
  if (Capacitor.isNativePlatform()) {
    void App.addListener("backButton", handler);
  } else {
    window.addEventListener("keydown", (event) => {
      if (event.key === "Escape") handler();
    });
  }
}

/** Closes the app on Android; a no-op in the browser. */
export function exitApp(): void {
  if (Capacitor.isNativePlatform()) void App.exitApp();
}
