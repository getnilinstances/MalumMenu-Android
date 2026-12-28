/**
 * Material 3 Expressive design tokens (dark scheme) for Ethereal.
 * Color roles, typography scale, shape scale and motion specs follow Material 3.
 */
export const M3 = {
    color: {
        primary: "#D0BCFF",
        onPrimary: "#381E72",
        primaryContainer: "#4F378B",
        onPrimaryContainer: "#EADDFF",
        secondary: "#CCC2DC",
        onSecondary: "#332D41",
        secondaryContainer: "#4A4458",
        onSecondaryContainer: "#E8DEF8",
        tertiary: "#EFB8C8",
        onTertiary: "#492532",
        surface: "#141218",
        onSurface: "#E6E0E9",
        surfaceVariant: "#49454F",
        onSurfaceVariant: "#CAC4D0",
        surfaceContainerLow: "#1D1B20",
        surfaceContainer: "#211F26",
        surfaceContainerHigh: "#2B2930",
        surfaceContainerHighest: "#36343B",
        outline: "#938F99",
        outlineVariant: "#49454F",
        error: "#F2B8B5",
        onError: "#601410",
        errorContainer: "#8C1D18"
    },
    shape: {
        extraSmall: 4,
        small: 8,
        medium: 12,
        large: 16,
        extraLarge: 20,
        huge: 28
    },
    motion: {
        standard: 300,
        emphasized: 420,
        quick: 180
    }
} as const;

/** Returns `#AARRGGBB` for a `#RRGGBB` token and an alpha 0..1. */
export function withAlpha(hex: string, alpha: number): string {
    const rgb = hex.replace("#", "").slice(-6);
    const alphaByte = Math.max(0, Math.min(255, Math.round(alpha * 255)));
    return `#${alphaByte.toString(16).padStart(2, "0")}${rgb}`;
}
