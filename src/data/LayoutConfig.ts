import type { GenericConfig } from "frida-java-menu";

import { I18n } from "../i18n/I18n";

import { VELOCITY_THEMES } from "../ui/velocity/Theme";

/**
 * Ethereal menu configuration for the Velocity-styled layout.
 * Built lazily (after I18n.init) so the window chrome uses the active locale.
 */
export function createVelocityConfig(): GenericConfig {
    const theme = VELOCITY_THEMES[0];

    return {
        color: {
            primaryText: theme.text,
            secondaryText: theme.accent,
            buttonBg: theme.dark,
            layoutBg: theme.elevated,
            collapseBg: theme.elevated,
            categoryBg: theme.accent,
            menu: theme.elevated
        },
        menu: {
            width: 700,
            height: 450,
            x: 100,
            y: 100
        },
        icon: {
            size: 50,
            alpha: 1
        },
        strings: {
            noOverlayPermission: I18n.t("menu.toasts.no_overlay_permission"),
            hide: I18n.t("menu.toasts.hide_button"),
            close: I18n.t("menu.toasts.close_button"),
            hideCallback: I18n.t("menu.toasts.hide_callback"),
            killCallback: I18n.t("menu.toasts.kill_callback")
        }
    };
}
