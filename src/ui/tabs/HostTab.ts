import { State } from "../../data/State";
import { I18n } from "../../i18n/I18n";
import { UnityUtils } from "../../utils/UnityUtils";
import { ModuleManager } from "../../core/ModuleManager";
import { HostModule } from "../../modules/Host";
import type { M3Tab } from "../m3/M3Layout";

export class HostTab {
    static draw(tab: M3Tab) {
        tab.card(I18n.t("menu.m3.cards.combat"), card => {
            card.toggle(I18n.t("menu.functions.no_kill_cooldown"), (state: boolean) => {
                State.noKillCooldown = state;
            });
            card.toggle(
                I18n.t("menu.functions.ban_mid_game"),
                (state: boolean) => {
                    State.banMidGame = state;
                },
                I18n.t("menu.functions.ban_mid_game_desc")
            );
        });

        tab.card(I18n.t("menu.m3.cards.player_filter"), card => {
            card.toggle(
                I18n.t("menu.functions.block_low_levels"),
                (state: boolean) => {
                    State.blockLowLevels = state;
                },
                I18n.t("menu.functions.block_low_levels_desc")
            );
            card.slider(I18n.t("menu.functions.min_level"), 1, 100, State.blockLowLevelsMin, (value: number) => {
                State.blockLowLevelsMin = value;
            });
        });

        tab.card(I18n.t("menu.m3.cards.role"), card => {
            card.toggle(
                I18n.t("menu.functions.force_my_role"),
                (state: boolean) => {
                    State.assignRoles = state;
                },
                I18n.t("menu.functions.force_my_role_desc")
            );
            const roles = ModuleManager.get(HostModule)?.getAssignableRoles() ?? ["Crewmate", "Impostor"];
            const selected = Math.max(0, roles.indexOf(State.assignedRole));
            card.choice(I18n.t("menu.functions.assign_role"), roles, selected, (index: number) => {
                State.assignedRole = roles[index] ?? State.assignedRole;
            });
        });

        tab.card(I18n.t("menu.m3.cards.map"), card => {
            card.toggle(
                I18n.t("menu.functions.flip_skeld"),
                UnityUtils.run((state: boolean) => {
                    State.flipSkeld = state;
                    ModuleManager.get(HostModule)?.setFlipSkeld(state);
                }),
                I18n.t("menu.functions.flip_skeld_desc")
            );
        });
    }
}
