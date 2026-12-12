/**
 * The window's size and position between launches. restoreBounds is pure and
 * unit-tested: a saved position is used only while it is still on a screen.
 */

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface WindowState extends Rect {
  maximized: boolean;
}

/** Big enough for the panels' desktop layout; the website is responsive below that. */
export const MIN_WIDTH = 880;
export const MIN_HEIGHT = 600;
const DEFAULT_WIDTH = 1280;
const DEFAULT_HEIGHT = 840;

/** How much of the window's top edge must be on a screen for it to be reachable. */
const VISIBLE_EDGE = 64;

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

/** The saved state if the file held one, else null. */
export function parseWindowState(json: string): WindowState | null {
  let value: unknown;
  try {
    value = JSON.parse(json);
  } catch {
    return null;
  }
  if (typeof value !== "object" || value === null) return null;
  const { x, y, width, height, maximized } = value as Record<string, unknown>;
  if (![x, y, width, height].every(isFiniteNumber)) return null;
  return {
    x: Math.round(x as number),
    y: Math.round(y as number),
    width: Math.round(width as number),
    height: Math.round(height as number),
    maximized: maximized === true,
  };
}

function centered(area: Rect, width: number, height: number): Rect {
  return {
    x: Math.round(area.x + (area.width - width) / 2),
    y: Math.round(area.y + (area.height - height) / 2),
    width,
    height,
  };
}

function topEdgeVisibleOn(bounds: Rect, area: Rect): boolean {
  const left = Math.max(bounds.x, area.x);
  const right = Math.min(bounds.x + bounds.width, area.x + area.width);
  const topInside = bounds.y >= area.y && bounds.y < area.y + area.height - VISIBLE_EDGE / 2;
  return topInside && right - left >= VISIBLE_EDGE;
}

/**
 * Where to open the window. `workAreas` are the screens' usable areas, the
 * primary first. A saved window keeps its place when its title bar is still
 * on one of them; otherwise it opens centered on the primary screen. The size
 * never drops below the minimum nor exceeds the screen it opens on.
 */
export function restoreBounds(saved: WindowState | null, workAreas: readonly Rect[]): WindowState {
  const primary = workAreas[0] ?? { x: 0, y: 0, width: DEFAULT_WIDTH, height: DEFAULT_HEIGHT };
  const fit = (area: Rect, width: number, height: number) => ({
    width: Math.max(MIN_WIDTH, Math.min(width, area.width)),
    height: Math.max(MIN_HEIGHT, Math.min(height, area.height)),
  });

  if (saved) {
    const home = workAreas.find((area) => topEdgeVisibleOn(saved, area));
    if (home) {
      const size = fit(home, saved.width, saved.height);
      return { x: saved.x, y: saved.y, ...size, maximized: saved.maximized };
    }
    const size = fit(primary, saved.width, saved.height);
    return { ...centered(primary, size.width, size.height), maximized: saved.maximized };
  }

  const size = fit(primary, DEFAULT_WIDTH, DEFAULT_HEIGHT);
  return { ...centered(primary, size.width, size.height), maximized: false };
}
