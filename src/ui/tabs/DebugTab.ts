import Java from "frida-java-bridge";

import { toast } from "frida-java-menu";

import { I18n } from "../../i18n/I18n";
import { JavaUtils } from "../../utils/JavaUtils";
import { UnityUtils } from "../../utils/UnityUtils";
import type { VelocityTab } from "../velocity/VelocityLayout";

export class DebugTab {
    static draw(tab: VelocityTab) {
        tab.card(I18n.t("menu.velocity.cards.system"), card => {
            const debugText = [
                `Frida v${Frida.version} (runtime: ${Script.runtime})`,
                `Unity version: ${Il2Cpp.unityVersion}`,
                `Android version: ${Java.androidVersion}`,
                `Architecture: ${Process.arch}`,
                `Platform: ${Process.platform}`,
                `PID: ${Process.id}`
            ];
            for (const text of debugText) {
                card.textView(text);
            }
        });

        tab.card(I18n.t("menu.velocity.cards.actions"), card => {
            card.button(I18n.t("menu.functions.go_to_main_menu"), () => {
                UnityUtils.LoadScene("MainMenu");
            });

            card.button(
                "Exit game",
                () => {
                    toast(I18n.t("menu.toasts.exit_game"), 0);
                },
                () => {
                    JavaUtils.exitFromApp();
                }
            );
        });
    }
}
