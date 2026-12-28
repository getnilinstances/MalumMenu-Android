import { State } from "../../data/State";
import { I18n } from "../../i18n/I18n";
import { UnityUtils } from "../../utils/UnityUtils";
import { ModuleManager } from "../../core/ModuleManager";
import { PlayerModule } from "../../modules/Player";
import { TweaksModule } from "../../modules/Tweaks";
import type { VelocityTab } from "../velocity/VelocityLayout";

export class RolesTab {
    static draw(tab: VelocityTab) {
        tab.card(I18n.t("menu.velocity.cards.tasks"), card => {
            card.button(
                I18n.t("menu.functions.complete_my_tasks"),
                UnityUtils.run(() => ModuleManager.get(PlayerModule)?.completeMyTasks())
            );
        });

        // Hydra-inspired: InfiniteInteractionRange / NoShapeshiftAnimation
        tab.card(I18n.t("menu.velocity.cards.roles"), card => {
            card.toggle(I18n.t("menu.functions.infinite_interaction_range"), (state: boolean) => {
                State.infiniteInteractionRange = state;
            });

            card.toggle(I18n.t("menu.functions.no_shapeshift_animation"), (state: boolean) => {
                State.noShapeshiftAnimation = state;
            });
        });

        // Hydra-inspired: UnlimitedMeetings
        tab.card(I18n.t("menu.velocity.cards.self"), card => {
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
