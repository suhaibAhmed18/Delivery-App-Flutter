import { describe, expect, it } from "vitest";

import { MIN_HEIGHT, MIN_WIDTH, parseWindowState, restoreBounds, type Rect } from "./window-state";

const PRIMARY: Rect = { x: 0, y: 0, width: 1920, height: 1040 };
const RIGHT: Rect = { x: 1920, y: 0, width: 2560, height: 1400 };

describe("parseWindowState", () => {
  it("reads a saved state", () => {
    expect(parseWindowState('{"x":10.4,"y":20,"width":1200,"height":800,"maximized":true}')).toEqual({
      x: 10,
      y: 20,
      width: 1200,
      height: 800,
      maximized: true,
    });
  });

  it.each(["", "not json", "null", "[]", '{"x":1,"y":2,"width":"wide","height":3}', '{"x":1e999,"y":0,"width":1,"height":1}'])(
    "ignores %s",
    (json) => {
      expect(parseWindowState(json)).toBeNull();
    },
  );
});

describe("restoreBounds", () => {
  it("opens a first window centered on the primary screen", () => {
    expect(restoreBounds(null, [PRIMARY, RIGHT])).toEqual({ x: 320, y: 100, width: 1280, height: 840, maximized: false });
  });

  it("puts a saved window back where it was, on any screen", () => {
    const saved = { x: 2100, y: 120, width: 1500, height: 1000, maximized: false };
    expect(restoreBounds(saved, [PRIMARY, RIGHT])).toEqual(saved);
  });

  it("keeps the maximized flag", () => {
    const saved = { x: 100, y: 100, width: 1000, height: 700, maximized: true };
    expect(restoreBounds(saved, [PRIMARY]).maximized).toBe(true);
  });

  it("re-centers a window whose screen was unplugged", () => {
    const saved = { x: 2100, y: 120, width: 1500, height: 1000, maximized: false };
    expect(restoreBounds(saved, [PRIMARY])).toEqual({ x: 210, y: 20, width: 1500, height: 1000, maximized: false });
  });

  it("re-centers a window whose title bar is off screen", () => {
    expect(restoreBounds({ x: 100, y: -500, width: 1000, height: 700, maximized: false }, [PRIMARY])).toMatchObject({ x: 460, y: 170 });
    expect(restoreBounds({ x: -980, y: 100, width: 1000, height: 700, maximized: false }, [PRIMARY])).toMatchObject({ x: 460, y: 170 });
  });

  it("keeps the size between the minimum and the screen", () => {
    const tiny = restoreBounds({ x: 10, y: 10, width: 200, height: 100, maximized: false }, [PRIMARY]);
    expect([tiny.width, tiny.height]).toEqual([MIN_WIDTH, MIN_HEIGHT]);
    const huge = restoreBounds({ x: 0, y: 0, width: 5000, height: 4000, maximized: false }, [PRIMARY]);
    expect([huge.width, huge.height]).toEqual([1920, 1040]);
  });
});
