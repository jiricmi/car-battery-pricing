import { App } from "@capacitor/app";
import { Capacitor } from "@capacitor/core";
import type { AppVersion } from "../core/index.ts";

/**
 * Version of the installed APK as set in android/app/build.gradle, or
 * null in the browser (`npm run dev`) or when Android won't tell.
 */
export async function readAppVersion(): Promise<AppVersion | null> {
  if (!Capacitor.isNativePlatform()) return null;
  try {
    const info = await App.getInfo();
    return { name: info.version, build: info.build };
  } catch (error) {
    console.error("Reading the app version failed", error);
    return null;
  }
}
