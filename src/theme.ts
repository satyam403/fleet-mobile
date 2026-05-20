/**
 * Apple-ish design tokens — matches the colour family used by the web app so
 * users moving between the two experiences feel at home.
 *
 * No light/dark switching at this scope; iOS/Android system controls (status
 * bar, navigation bar) follow the user's device theme via expo-status-bar.
 */
import { Platform } from "react-native";

export const C = {
  // Brand & primary
  primary:        "#1d1d1f",       // Apple "almost-black"
  primaryFg:      "#ffffff",

  // Status colours (matches web `sColor` palette)
  blue:           "#1e40af",  blueBg:    "#eff6ff",  blueBorder:   "#bfdbfe",
  green:          "#15803d",  greenBg:   "#f0fdf4",  greenBorder:  "#bbf7d0",
  red:            "#b91c1c",  redBg:     "#fef2f2",  redBorder:    "#fecaca",
  amber:          "#b45309",  amberBg:   "#fffbeb",  amberBorder:  "#fde68a",
  purple:         "#6d28d9",  purpleBg:  "#f5f3ff",  purpleBorder: "#ddd6fe",
  teal:           "#0f766e",  tealBg:    "#f0fdfa",  tealBorder:   "#99f6e4",

  // Surfaces
  background:     "#f5f5f7",
  card:           "#ffffff",
  cardBorder:     "rgba(0,0,0,0.07)",
  divider:        "#e5e5ea",
  muted:          "#f1f5f9",

  // Text
  fg:             "#0f172a",
  mutedFg:        "#64748b",
  placeholder:    "#a1a1aa",
} as const;

export const SHADOW = Platform.select({
  ios:     { shadowColor: "#000", shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.06, shadowRadius: 12 },
  android: { elevation: 2 },
  default: {},
});

/** Touch targets ≥ 44 px on iOS, ≥ 48 px on Android per platform HIG. */
export const TAP_TARGET = Platform.select({ ios: 44, android: 48, default: 44 });

export const RADIUS = { sm: 6, md: 10, lg: 14, xl: 18 } as const;
export const SPACING = { xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 24 } as const;
export const FONT_SIZE = { xs: 11, sm: 13, base: 15, lg: 17, xl: 20, xxl: 24, title: 28 } as const;
