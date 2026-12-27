import { describe, expect, it } from "vitest";

import { buildBackdropFilter, getAppearanceProps, resolveBackgroundState } from "./appearance";

describe("appearance helpers", () => {
  it("builds inline backdrop filters for numeric and keyword values", () => {
    expect(
      buildBackdropFilter({ blur: "md", saturate: 120, brightness: 90, contrast: 85, grayscale: 20, hueRotate: 45 }),
    ).toBe("blur(12px) saturate(120%) brightness(90%) contrast(85%) grayscale(20%) hue-rotate(45deg)");
    expect(buildBackdropFilter({ blur: 18, saturate: "" })).toBe("blur(18px)");
    expect(buildBackdropFilter({ blur: "none" })).toBe("");
    expect(buildBackdropFilter(null)).toBe("");
  });

  it("handles disabled pure-canvas background mode", () => {
    const state = resolveBackgroundState(
      { background: { image: "/api/assets/wallpapers/bg.jpg", disabled: true, blur: 10, lightOpacity: 80 } },
      "light",
    );
    expect(state).toEqual({ backgroundImage: "", opacity: 0, backdropFilter: "", disabled: true });
  });

  it("applies light and dark independent opacity with fallback to opacity and backgroundOpacity", () => {
    const settings = {
      backgroundOpacity: 0.4,
      background: {
        image: "/bg.jpg",
        opacity: 70,
        lightOpacity: 90,
        darkOpacity: 40,
      },
    };
    expect(resolveBackgroundState(settings, "light").opacity).toBeCloseTo(0.1);
    expect(resolveBackgroundState(settings, "dark").opacity).toBeCloseTo(0.6);

    const legacyObj = { background: { image: "/bg.jpg", opacity: 75 } };
    expect(resolveBackgroundState(legacyObj, "light").opacity).toBeCloseTo(0.25);
    expect(resolveBackgroundState(legacyObj, "dark").opacity).toBeCloseTo(0.25);

    const legacyStr = { background: "/bg.jpg", backgroundOpacity: 0.3 };
    expect(resolveBackgroundState(legacyStr, "dark").opacity).toBeCloseTo(0.3);
  });

  it("clamps resolved opacity to [0, 1]", () => {
    expect(resolveBackgroundState({ background: { image: "/bg.jpg", opacity: 150 } }, "dark").opacity).toBe(0);
    expect(resolveBackgroundState({ background: { image: "/bg.jpg", opacity: -20 } }, "dark").opacity).toBe(1);
  });

  it("rewrites local wallpaper URL for public sign-in only when requested", () => {
    const settings = { background: { image: "/api/assets/wallpapers/my-bg.webp" } };
    expect(resolveBackgroundState(settings, "dark").backgroundImage).toBe("/api/assets/wallpapers/my-bg.webp");
    expect(resolveBackgroundState(settings, "dark", { forPublicSignIn: true }).backgroundImage).toBe(
      "/api/public/wallpaper?v=my-bg.webp",
    );
  });

  it("returns empty appearance props when custom radius/opacity are unset", () => {
    expect(getAppearanceProps({})).toEqual({ style: {}, dataAttrs: {} });
  });

  it("clamps and formats custom cardRadius and cardOpacity CSS vars", () => {
    expect(getAppearanceProps({ cardRadius: 30, cardOpacity: -5 })).toEqual({
      style: { "--card-radius": "24px", "--card-bg-opacity": "0%" },
      dataAttrs: { "data-custom-radius": "true", "data-custom-card-opacity": "true" },
    });
    expect(getAppearanceProps({ cardRadius: 12 })).toEqual({
      style: { "--card-radius": "12px" },
      dataAttrs: { "data-custom-radius": "true" },
    });
  });
});
