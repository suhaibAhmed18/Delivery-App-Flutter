import { app } from "electron";

const SIX_HOURS = 6 * 60 * 60 * 1000;

/**
 * Automatic updates through electron-updater. Off until the app is built with
 * UPDATE_FEED_URL (see README); the build then writes the feed into
 * app-update.yml, and updates must be code-signed to install.
 */
export async function startAutoUpdates(updateFeed: string | null): Promise<void> {
  if (updateFeed === null || !app.isPackaged) return;
  const { autoUpdater } = await import("electron-updater");
  const check = () => {
    autoUpdater.checkForUpdatesAndNotify().catch((error: unknown) => {
      console.error("Update check failed:", error);
    });
  };
  check();
  setInterval(check, SIX_HOURS).unref();
}
