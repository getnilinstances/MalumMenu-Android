import { I18n } from "../../i18n/I18n";
import { UnityUtils } from "../../utils/UnityUtils";
import { ModuleManager } from "../../core/ModuleManager";
import { HostModule } from "../../modules/Host";
import type { M3Tab } from "../m3/M3Layout";

export class ShipTab {
    static draw(tab: M3Tab) {
        tab.card(I18n.t("menu.m3.cards.meeting"), card => {
            card.button(
                I18n.t("menu.functions.call_meeting"),
                UnityUtils.run(() => ModuleManager.get(HostModule)?.callMeeting()),
                { style: "filled" }
            );
        });

        tab.card(I18n.t("menu.m3.cards.vents"), card => {
            card.button(
                I18n.t("menu.functions.kick_vents"),
                UnityUtils.run(() => ModuleManager.get(HostModule)?.kickVents()),
                { style: "tonal" }
            );
        });
    }
}
