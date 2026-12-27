export const BACKDROP_BLUR_PX = {
  none: 0,
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  "2xl": 40,
  "3xl": 64,
};

export const BACKGROUND_FILTER_KEYS = ["blur", "saturate", "brightness", "contrast", "grayscale", "hueRotate"];

const LOCAL_WALLPAPER_PATTERN = /^\/api\/assets\/wallpapers\/([a-z0-9._-]+)$/i;

function isConfigured(value) {
  return value !== undefined && value !== null && value !== "";
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function toFiniteNumber(value) {
  if (!isConfigured(value)) return undefined;
  const num = Number(value);
  return Number.isFinite(num) ? num : undefined;
}

export function buildBackdropFilter(bg) {
  if (!bg || typeof bg !== "object") return "";

  const parts = [];
  if (isConfigured(bg.blur)) {
    const px = typeof bg.blur === "number" ? bg.blur : (BACKDROP_BLUR_PX[bg.blur] ?? Number(bg.blur));
    if (Number.isFinite(px) && px > 0) parts.push(`blur(${px}px)`);
  }

  const saturate = toFiniteNumber(bg.saturate);
  if (saturate !== undefined) parts.push(`saturate(${saturate}%)`);

  const brightness = toFiniteNumber(bg.brightness);
  if (brightness !== undefined) parts.push(`brightness(${brightness}%)`);

  const contrast = toFiniteNumber(bg.contrast);
  if (contrast !== undefined) parts.push(`contrast(${contrast}%)`);

  const grayscale = toFiniteNumber(bg.grayscale);
  if (grayscale !== undefined) parts.push(`grayscale(${grayscale}%)`);

  const hueRotate = toFiniteNumber(bg.hueRotate);
  if (hueRotate !== undefined) parts.push(`hue-rotate(${hueRotate}deg)`);

  return parts.join(" ");
}

export function resolveBackgroundState(settings, theme, { forPublicSignIn = false } = {}) {
  const rawBg = settings?.background;
  if (rawBg && typeof rawBg === "object" && rawBg.disabled === true) {
    return {
      backgroundImage: "",
      opacity: 0,
      backdropFilter: "",
      disabled: true,
    };
  }

  let backgroundImage = "";
  let opacity = settings?.backgroundOpacity ?? 0;
  let backdropFilter = "";

  if (rawBg) {
    if (typeof rawBg === "object") {
      backgroundImage = rawBg.image || "";
      const effectiveTheme = theme === "light" ? "light" : "dark";
      const themedOpacity =
        effectiveTheme === "light" ? toFiniteNumber(rawBg.lightOpacity) : toFiniteNumber(rawBg.darkOpacity);
      const fallbackBgOpacity = toFiniteNumber(rawBg.opacity);

      if (themedOpacity !== undefined) {
        opacity = 1 - themedOpacity / 100;
      } else if (fallbackBgOpacity !== undefined) {
        opacity = 1 - fallbackBgOpacity / 100;
      }

      if (BACKGROUND_FILTER_KEYS.some((key) => isConfigured(rawBg[key]))) {
        backdropFilter = buildBackdropFilter(rawBg);
      }
    } else {
      backgroundImage = String(rawBg);
    }
  }

  opacity = clamp(Number.isFinite(Number(opacity)) ? Number(opacity) : 0, 0, 1);
  opacity = Math.round(opacity * 10000) / 10000;

  if (forPublicSignIn && backgroundImage) {
    const match = backgroundImage.match(LOCAL_WALLPAPER_PATTERN);
    if (match) {
      backgroundImage = `/api/public/wallpaper?v=${encodeURIComponent(match[1])}`;
    }
  }

  return {
    backgroundImage,
    opacity,
    backdropFilter,
    disabled: false,
  };
}

export function getAppearanceProps(settings) {
  const style = {};
  const dataAttrs = {};

  const radius = toFiniteNumber(settings?.cardRadius);
  if (radius !== undefined) {
    style["--card-radius"] = `${clamp(radius, 0, 24)}px`;
    dataAttrs["data-custom-radius"] = "true";
  }

  const cardOpacity = toFiniteNumber(settings?.cardOpacity);
  if (cardOpacity !== undefined) {
    style["--card-bg-opacity"] = `${clamp(cardOpacity, 0, 100)}%`;
    dataAttrs["data-custom-card-opacity"] = "true";
  }

  return { style, dataAttrs };
}
