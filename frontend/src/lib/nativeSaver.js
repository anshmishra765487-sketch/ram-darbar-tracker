import { Capacitor, registerPlugin } from "@capacitor/core";

/**
 * Native Android plugin (see android/app/src/main/java/.../BiltySaverPlugin.java).
 * Only available inside the Android app build; on the web it is never called.
 */
export const BiltySaver = registerPlugin("BiltySaver");

export function isAndroidApp() {
  return Capacitor.getPlatform() === "android";
}
