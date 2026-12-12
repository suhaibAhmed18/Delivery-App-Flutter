/**
 * Greenhouse Partner: the restaurant and operations panels in a desktop
 * window. The window shows the website and nothing else; it has no preload
 * script and no Node.js, so the website runs as it does in a browser. The
 * rules for where it may go and what it may use are in policy.ts.
 */
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

import {
  app,
  BrowserWindow,
  dialog,
  Menu,
  nativeTheme,
  net,
  protocol,
  screen,
  session,
  shell,
  type WebContents,
} from "electron";

import { parseAppConfig, type AppConfig } from "./config";
import { buildAppMenu, editContextMenu } from "./menu";
import { canOpenExternally, navigationDecision, newWindowDecision, permissionDecision, showsOfflineScreen } from "./policy";
import {
  isOfflinePage,
  offlinePageUrl,
  resolveShellFile,
  retryTarget,
  retryTargetOfOfflinePage,
  SHELL_SCHEME,
} from "./shell-pages";
import { startAutoUpdates } from "./updater";
import { MIN_HEIGHT, MIN_WIDTH, parseWindowState, restoreBounds, type WindowState } from "./window-state";

/** Matches appId in electron-builder.config.cjs; Windows ties notifications to it. */
const APP_ID = "com.greenhouse.partner";

/** The website's page backgrounds, so the window never flashes white. */
const BACKGROUND = { light: "#F2F6EE", dark: "#0E1712" };

/** Where someone lands: their panel when signed in, else sign-in (which returns here). */
const START_PATH = "/home";

const STATIC_ROOT = path.join(__dirname, "static");

// app://shell/ serves the offline screen from inside the app, instead of
// file://. Must be declared before the app is ready.
protocol.registerSchemesAsPrivileged([{ scheme: SHELL_SCHEME, privileges: { standard: true, secure: true } }]);

let mainWindow: BrowserWindow | null = null;

function background(): string {
  return nativeTheme.shouldUseDarkColors ? BACKGROUND.dark : BACKGROUND.light;
}

function loadConfig(): AppConfig {
  return parseAppConfig(readFileSync(path.join(__dirname, "app-config.json"), "utf8"));
}

function openExternally(url: string, siteOrigin: string): void {
  if (!canOpenExternally(url, siteOrigin)) {
    console.warn("Refused to open outside the app:", url);
    return;
  }
  // Logs the site or the scheme, never a phone number or email address.
  const { origin, protocol } = new URL(url);
  shell.openExternal(url).then(
    () => {
      console.info("Opened outside the app:", origin === "null" ? protocol : origin);
    },
    (error: unknown) => {
      console.error("Could not open outside the app:", origin === "null" ? protocol : origin, error);
    },
  );
}

/** Applies the navigation, window and offline rules to every page the app creates. */
function secureContents(contents: WebContents, siteOrigin: string): void {
  // No <webview> tags (also off in webPreferences).
  contents.on("will-attach-webview", (event) => {
    event.preventDefault();
  });

  // window.open and target="_blank": never a second window.
  contents.setWindowOpenHandler(({ url }) => {
    if (newWindowDecision(url, siteOrigin) === "external") openExternally(url, siteOrigin);
    else console.warn("Refused a new window:", url);
    return { action: "deny" };
  });

  // Links and scripts in the page, then redirects from the server.
  const guard = (event: Electron.Event, url: string) => {
    const decision = navigationDecision(url, siteOrigin);
    if (decision === "allow") return;
    event.preventDefault();
    if (decision === "external") openExternally(url, siteOrigin);
    else console.warn("Refused to navigate:", url);
  };
  contents.on("will-navigate", (event) => {
    guard(event, event.url);
  });
  contents.on("will-redirect", (event) => {
    if (event.isMainFrame) guard(event, event.url);
  });

  // The site is unreachable: show the offline screen, not Chromium's error page.
  contents.on("did-fail-load", (_event, errorCode, errorDescription, validatedURL, isMainFrame) => {
    if (!showsOfflineScreen(errorCode, isMainFrame) || isOfflinePage(validatedURL)) return;
    const target = retryTarget(validatedURL, siteOrigin);
    contents.loadURL(offlinePageUrl(target, errorDescription)).catch((error: unknown) => {
      console.error("Could not show the offline screen:", error);
    });
  });

  contents.on("context-menu", (_event, params) => {
    const menu = editContextMenu(params, (word) => {
      contents.replaceMisspelling(word);
    });
    const window = BrowserWindow.fromWebContents(contents);
    if (menu && window) menu.popup({ window });
  });
}

/** Grants notifications to the website and refuses everything else. */
function securePermissions(siteOrigin: string): void {
  const ses = session.defaultSession;
  ses.setPermissionRequestHandler((_contents, permission, callback, details) => {
    callback(permissionDecision(permission, details.requestingUrl, siteOrigin));
  });
  ses.setPermissionCheckHandler((_contents, permission, requestingOrigin) =>
    permissionDecision(permission, requestingOrigin, siteOrigin),
  );
  ses.setDevicePermissionHandler(() => false);
}

/** Serves app://shell/ from the static folder, and only that. */
function serveShellPages(): void {
  protocol.handle(SHELL_SCHEME, async (request) => {
    const found = resolveShellFile(request.url, STATIC_ROOT);
    if (!found) return new Response("Not found", { status: 404 });
    const file = await net.fetch(pathToFileURL(found.file).href);
    return new Response(file.body, {
      status: file.status,
      headers: { "content-type": found.contentType, "x-content-type-options": "nosniff" },
    });
  });
}

function windowStateFile(): string {
  return path.join(app.getPath("userData"), "window-state.json");
}

function readWindowState(): WindowState | null {
  try {
    return parseWindowState(readFileSync(windowStateFile(), "utf8"));
  } catch {
    return null;
  }
}

function saveWindowState(window: BrowserWindow): void {
  const state: WindowState = { ...window.getNormalBounds(), maximized: window.isMaximized() };
  try {
    writeFileSync(windowStateFile(), JSON.stringify(state));
  } catch (error) {
    console.error("Could not save the window's position:", error);
  }
}

function reload(siteOrigin: string): void {
  const contents = mainWindow?.webContents;
  if (!contents) return;
  const current = contents.getURL();
  if (isOfflinePage(current)) {
    contents.loadURL(retryTargetOfOfflinePage(current, siteOrigin)).catch(() => {
      // did-fail-load shows the offline screen again.
    });
  } else {
    contents.reload();
  }
}

function createWindow(config: AppConfig): BrowserWindow {
  const primary = screen.getPrimaryDisplay();
  const others = screen.getAllDisplays().filter((display) => display.id !== primary.id);
  const state = restoreBounds(readWindowState(), [primary, ...others].map((display) => display.workArea));

  const window = new BrowserWindow({
    x: state.x,
    y: state.y,
    width: state.width,
    height: state.height,
    minWidth: MIN_WIDTH,
    minHeight: MIN_HEIGHT,
    show: false,
    title: app.name,
    backgroundColor: background(),
    webPreferences: {
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      nodeIntegrationInSubFrames: false,
      nodeIntegrationInWorker: false,
      webviewTag: false,
      safeDialogs: true,
      devTools: !app.isPackaged,
      // Restaurants keep the panel minimized or behind the till while they
      // wait for orders. Chromium slows a hidden page's timers to once a
      // second, and after five minutes to once a minute, which would delay
      // new-order checks and alert sounds. The panel keeps full speed.
      backgroundThrottling: false,
    },
  });

  // maximize() also shows a hidden window, so it waits for the first paint too.
  const show = () => {
    if (window.isDestroyed() || window.isVisible()) return;
    if (state.maximized) {
      window.maximize();
      window.focus();
    } else {
      window.show();
    }
  };
  window.once("ready-to-show", show);
  // A slow first page still gets a window in the theme's color.
  setTimeout(show, 3000);

  window.on("close", () => {
    saveWindowState(window);
  });
  const recolor = () => {
    if (!window.isDestroyed()) window.setBackgroundColor(background());
  };
  nativeTheme.on("updated", recolor);
  window.on("closed", () => {
    nativeTheme.off("updated", recolor);
    if (mainWindow === window) mainWindow = null;
  });

  window.loadURL(`${config.siteOrigin}${START_PATH}`).catch(() => {
    // did-fail-load shows the offline screen.
  });
  return window;
}

function focus(window: BrowserWindow): void {
  if (window.isMinimized()) window.restore();
  window.show();
  window.focus();
}

function main(): void {
  let config: AppConfig;
  try {
    config = loadConfig();
  } catch (error) {
    app.whenReady().then(() => {
      dialog.showErrorBox("Greenhouse Partner can't start", `This copy of the app is damaged. Reinstall it.\n\n${String(error)}`);
      app.quit();
    }, () => {
      app.quit();
    });
    return;
  }

  // One window, one copy: opening the app again brings the first one forward.
  if (!app.requestSingleInstanceLock()) {
    app.quit();
    return;
  }
  app.on("second-instance", () => {
    if (mainWindow) focus(mainWindow);
  });

  if (process.platform === "win32") app.setAppUserModelId(APP_ID);
  // Skips building Electron's default menu at startup; ours is set when ready.
  Menu.setApplicationMenu(null);
  app.on("web-contents-created", (_event, contents) => {
    secureContents(contents, config.siteOrigin);
  });

  app.whenReady().then(() => {
    securePermissions(config.siteOrigin);
    serveShellPages();
    Menu.setApplicationMenu(
      buildAppMenu({
        reload: () => {
          reload(config.siteOrigin);
        },
        openTerms: () => {
          openExternally(`${config.siteOrigin}/legal/terms`, config.siteOrigin);
        },
        openPrivacy: () => {
          openExternally(`${config.siteOrigin}/legal/privacy`, config.siteOrigin);
        },
      }),
    );
    mainWindow = createWindow(config);
    startAutoUpdates(config.updateFeed).catch((error: unknown) => {
      console.error("Automatic updates failed to start:", error);
    });

    // macOS keeps the app running with no window; the Dock icon reopens it.
    app.on("activate", () => {
      if (BrowserWindow.getAllWindows().length === 0) mainWindow = createWindow(config);
    });
  }, (error: unknown) => {
    console.error("Electron failed to start:", error);
    app.quit();
  });

  app.on("window-all-closed", () => {
    if (process.platform !== "darwin") app.quit();
  });
}

main();
