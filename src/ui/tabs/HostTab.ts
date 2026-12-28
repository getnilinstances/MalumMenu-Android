import { I18n } from "../../i18n/I18n";
import { UnityUtils } from "../../utils/UnityUtils";
import { ModuleManager } from "../../core/ModuleManager";
import { HostModule } from "../../modules/Host";
import { State } from "../../data/State";
import type { VelocityTab } from "../velocity/VelocityLayout";

export class HostTab {
    static draw(tab: VelocityTab) {
        tab.card(I18n.t("menu.velocity.cards.host"), card => {
            card.toggle(I18n.t("menu.functions.no_kill_cooldown"), (state: boolean) => {
                State.noKillCooldown = state;
            });

            card.button(
                I18n.t("menu.functions.force_start_game"),
                UnityUtils.run(() => ModuleManager.get(HostModule)?.forceStartGame())
            );

            card.button(
                I18n.t("menu.functions.skip_meeting"),
                UnityUtils.run(() => ModuleManager.get(HostModule)?.skipMeeting())
            );
        });

        // Hydra-inspired host toggles
        tab.card(I18n.t("menu.velocity.cards.lobby"), card => {
            card.toggle(I18n.t("menu.functions.no_game_end"), (state: boolean) => {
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
