import { I18n } from "../../i18n/I18n";
import { State } from "../../data/State";
import { ModuleManager } from "../../core/ModuleManager";
import { UnityUtils } from "../../utils/UnityUtils";
import { ShipModule } from "../../modules/Ship";
import type { VelocityTab } from "../velocity/VelocityLayout";

export class ShipTab {
    static draw(meeting: VelocityTab, vents: VelocityTab) {
        meeting.card(I18n.t("menu.velocity.cards.meeting"), card => {
            card.button(
                I18n.t("menu.functions.call_meeting"),
                UnityUtils.run(() => ModuleManager.get(ShipModule)?.callMeeting())
            );
        });

        meeting.card(I18n.t("menu.velocity.cards.sabotage"), card => {
            card.button(
                I18n.t("menu.functions.sabotage_reactor"),
                UnityUtils.run(() => ModuleManager.get(ShipModule)?.sabotageReactor())
            );

            card.button(
                I18n.t("menu.functions.open_sabotage_map"),
                UnityUtils.run(() => ModuleManager.get(ShipModule)?.openSabotageMap())
            );
        });

        vents.card(I18n.t("menu.velocity.cards.vents"), card => {
            card.toggle(I18n.t("menu.functions.unlock_vents"), (state: boolean) => {
                State.unlockVents = state;
            });

            card.button(
                I18n.t("menu.functions.kick_vents"),
                UnityUtils.run(() => ModuleManager.get(ShipModule)?.kickVents())
            );

            card.toggle(I18n.t("menu.functions.walk_in_vents"), (state: boolean) => {
                State.walkInVents = state;
            });
        });
    }
}
