import { State } from "../../data/State";
import { I18n } from "../../i18n/I18n";
import { UnityUtils } from "../../utils/UnityUtils";
import { ModuleManager } from "../../core/ModuleManager";
import { HostModule } from "../../modules/Host";
import type { M3Tab } from "../m3/M3Layout";

export class LobbyTab {
    static draw(tab: M3Tab) {
        tab.card(I18n.t("menu.m3.cards.lobby_actions"), card => {
            card.button(
                I18n.t("menu.functions.force_start_game"),
                UnityUtils.run(() => ModuleManager.get(HostModule)?.forceStartGame()),
                { style: "filled" }
            );
            card.button(
                I18n.t("menu.functions.skip_meeting"),
                UnityUtils.run(() => ModuleManager.get(HostModule)?.skipMeeting()),
                { style: "tonal" }
            );
        });

        tab.card(I18n.t("menu.m3.cards.lobby_rules"), card => {
            card.toggle(I18n.t("menu.functions.disable_game_end"), (state: boolean) => {
                State.noGameEnd = state;
            });
            card.toggle(I18n.t("menu.functions.disable_meetings"), (state: boolean) => {
                State.disableMeetings = state;
            });
            card.toggle(I18n.t("menu.functions.disable_vent_clean"), (state: boolean) => {
                State.disableVentClean = state;
            });
            card.toggle(I18n.t("menu.functions.disable_zipline"), (state: boolean) => {
                State.disableZipline = state;
            });
            card.toggle(I18n.t("menu.functions.disable_spore_triggers"), (state: boolean) => {
                State.disableSporeTriggers = state;
            });
        });
    }
}
