import { State } from "../../data/State";
import { I18n } from "../../i18n/I18n";
import { UnityUtils } from "../../utils/UnityUtils";
import { ModuleManager } from "../../core/ModuleManager";
import { PlayerModule } from "../../modules/Player";
import { TweaksModule } from "../../modules/Tweaks";
import type { M3Tab } from "../m3/M3Layout";

export class RolesTab {
    static draw(tab: M3Tab) {
        tab.card(I18n.t("menu.m3.cards.tasks"), card => {
            card.button(
                I18n.t("menu.functions.complete_my_tasks"),
                UnityUtils.run(() => ModuleManager.get(PlayerModule)?.completeMyTasks()),
                { style: "filled" }
            );
        });

        tab.card(I18n.t("menu.m3.cards.roles"), card => {
            card.toggle(I18n.t("menu.functions.infinite_interaction_range"), (state: boolean) => {
                State.infiniteInteractionRange = state;
            });
            card.toggle(I18n.t("menu.functions.no_shapeshift_animation"), (state: boolean) => {
                State.noShapeshiftAnimation = state;
            });
        });

        tab.card(I18n.t("menu.m3.cards.self"), card => {
            card.toggle(
                I18n.t("menu.functions.unlimited_meetings"),
                UnityUtils.run((state: boolean) => {
                    State.unlimitedMeetings = state;
                    ModuleManager.get(TweaksModule)?.setUnlimitedMeetings(state);
                })
            );
        });
    }
}
