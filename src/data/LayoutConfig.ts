import type { GenericConfig } from "frida-java-menu";

import { I18n } from "../i18n/I18n";
import { M3 } from "../ui/m3/Theme";

/** Material 3 Expressive configuration for the host-only Ethereal menu. */
export function createM3Config(): GenericConfig {
    return {
        color: {
            primaryText: M3.color.onSurface,
            secondaryText: M3.color.onSurfaceVariant,
            buttonBg: M3.color.surfaceContainer,
            layoutBg: M3.color.surfaceContainerLow,
            collapseBg: M3.color.surfaceContainerHigh,
            categoryBg: M3.color.primaryContainer,
            menu: M3.color.surface
        },
        menu: {
            width: 700,
            height: 480,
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
