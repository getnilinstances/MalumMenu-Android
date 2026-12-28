import { I18n } from "../../i18n/I18n";
import { State } from "../../data/State";
import { UwUifyModule } from "../../modules/UwUify";
import { UnityUtils } from "../../utils/UnityUtils";
import { ModuleManager } from "../../core/ModuleManager";
import { PassiveModule } from "../../modules/Passive";
import { TweaksModule } from "../../modules/Tweaks";
import type { VelocityTab } from "../velocity/VelocityLayout";

export class PassiveTab {
    static draw(general: VelocityTab, extras: VelocityTab) {
        general.card(I18n.t("menu.velocity.cards.cosmetics_display"), card => {
            card.toggle(I18n.t("menu.functions.unlock_cosmetics"), (state: boolean) => {
                State.unlockCosmetics = state;
            });

            card.toggle(
                I18n.t("menu.functions.full_resolution"),
                UnityUtils.run((state: boolean) => {
                    ModuleManager.get(PassiveModule)?.toggleFullResolution(state);
                })
            );

            card.toggle(I18n.t("menu.functions.no_penalties"), (state: boolean) => {
                State.noPenalties = state;
            });

            card.toggle(I18n.t("menu.functions.disable_analytics"), (state: boolean) => {
                State.disableAnalytics = state;
            });
        });

        extras.card(I18n.t("menu.velocity.cards.fun"), card => {
            card.toggle(
                I18n.t("menu.functions.uwuify"),
                UnityUtils.run((state: boolean) => {
                    State.uwuifyMode = state;
                    ModuleManager.get(UwUifyModule)?.toggleUwUify(state);
                })
            );

            card.toggle(I18n.t("menu.functions.keyboard_mode"), (state: boolean) => {
                State.keyboardMode = state;
            });

            card.textView(I18n.t("menu.functions.keyboard_mode_note"));
        });

        // Hydra-inspired: UnlockFPS
        extras.card(I18n.t("menu.velocity.cards.performance"), card => {
            card.toggle(
                I18n.t("menu.functions.unlock_fps"),
                UnityUtils.run((state: boolean) => {
                    State.unlockFps = state;
                    ModuleManager.get(TweaksModule)?.setUnlockFps(state);
                })
            );
        });
    }
}
