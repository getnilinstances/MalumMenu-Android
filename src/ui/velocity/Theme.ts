/**
 * Velocity-inspired theme palette.
 *
 * Colors and theme order are ported from Velocity-Android's `menu.cpp`:
 *   accent, dark, text, elevated.
 * Five selectable themes are kept; the active theme is persisted in
 * sharedPreferences by VelocityLayout.
 */
export interface VelocityTheme {
    name: string;
    accent: string;
    dark: string;
    text: string;
    elevated: string;
}

export const VELOCITY_THEMES: VelocityTheme[] = [
    { name: "periwinkle", accent: "#ADC0FF", dark: "#111111", text: "#DDE5FF", elevated: "#1F1F23" },
    { name: "lavender", accent: "#BEA4FF", dark: "#121117", text: "#EBE5FF", elevated: "#221F2B" },
    { name: "mint", accent: "#7AE0B5", dark: "#0E1413", text: "#DEF6EE", elevated: "#192723" },
    { name: "amber", accent: "#FFAB70", dark: "#16110F", text: "#FFE8D6", elevated: "#2B201A" },
    { name: "mono", accent: "#D2D6E0", dark: "#121214", text: "#E8EBF2", elevated: "#232327" }
];

export const THEME_PREFERENCE_KEY = "ethereal_theme";

/** Converts a `#RRGGBB` color and an alpha (0..1) into an Android `#AARRGGBB` string. */
export function withAlpha(hex: string, alpha: number): string {
    const rgb = hex.replace("#", "").slice(-6);
    const alphaByte = Math.max(0, Math.min(255, Math.round(alpha * 255)));
    return `#${alphaByte.toString(16).padStart(2, "0")}${rgb}`;
}

/** Returns the RGB portion of a `#RRGGBB` color as an uppercase hex string without `#`. */
export function rgbHex(hex: string): string {
    return hex.replace("#", "").slice(-6).toUpperCase();
}
