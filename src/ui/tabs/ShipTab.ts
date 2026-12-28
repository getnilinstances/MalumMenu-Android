import { I18n } from "../../i18n/I18n";
import { State } from "../../data/State";
import { UnityUtils } from "../../utils/UnityUtils";
import { ModuleManager } from "../../core/ModuleManager";
import { ShipModule } from "../../modules/Ship";
import type { M3Tab } from "../m3/M3Layout";

export class ShipTab {
    static draw(tab: M3Tab) {
        tab.card(I18n.t("menu.m3.cards.meeting"), card => {
            card.button(
                I18n.t("menu.functions.call_meeting"),
                UnityUtils.run(() => ModuleManager.get(ShipModule)?.callMeeting()),
                { style: "filled" }
            );
        });

        tab.card(I18n.t("menu.m3.cards.sabotage"), card => {
            card.button(
                I18n.t("menu.functions.sabotage_reactor"),
                UnityUtils.run(() => ModuleManager.get(ShipModule)?.sabotageReactor()),
                { style: "tonal" }
            );
            card.button(
                I18n.t("menu.functions.open_sabotage_map"),
                UnityUtils.run(() => ModuleManager.get(ShipModule)?.openSabotageMap()),
                { style: "outlined" }
            );
        });

        tab.card(I18n.t("menu.m3.cards.vents"), card => {
            card.toggle(I18n.t("menu.functions.unlock_vents"), (state: boolean) => {
                State.unlockVents = state;
            });
            card.button(
                I18n.t("menu.functions.kick_vents"),
                UnityUtils.run(() => ModuleManager.get(ShipModule)?.kickVents()),
                { style: "tonal" }
            );
            card.toggle(I18n.t("menu.functions.walk_in_vents"), (state: boolean) => {
                State.walkInVents = state;
            });
        });
    }
}
