import { State } from "../../data/State";
import { I18n } from "../../i18n/I18n";
import type { M3Tab } from "../m3/M3Layout";

export class AnticheatTab {
    static draw(tab: M3Tab) {
        tab.card(I18n.t("menu.m3.cards.anticheat"), card => {
            card.toggle(
                I18n.t("menu.functions.anticheat_enabled"),
                (state: boolean) => {
                    State.anticheatEnabled = state;
                },
                undefined,
                true
            );
            card.toggle(
                I18n.t("menu.functions.anticheat_notify"),
                (state: boolean) => {
                    State.anticheatNotify = state;
                },
                undefined,
                true
            );
            card.toggle(
                I18n.t("menu.functions.anticheat_discard"),
                (state: boolean) => {
                    State.anticheatDiscard = state;
                },
                undefined,
                true
            );
        });

        tab.card(I18n.t("menu.m3.cards.punishment"), card => {
            const punishments = ["None", "Kick", "ErrorKick", "Ban"];
            const selected = Math.max(0, punishments.indexOf(State.anticheatPunishment));
            card.choice(I18n.t("menu.functions.anticheat_punishment"), ["None", "Kick", "Error Kick", "Ban"], selected, (index: number) => {
                State.anticheatPunishment = punishments[index] ?? "None";
            });
        });

        tab.card(I18n.t("menu.m3.cards.checks"), card => {
            card.toggle(
                I18n.t("menu.functions.ac_enter_vent"),
                (state: boolean) => {
                    State.acEnterVent = state;
                },
                undefined,
                true
            );
            card.toggle(
                I18n.t("menu.functions.ac_exit_vent"),
                (state: boolean) => {
                    State.acExitVent = state;
                },
                undefined,
                true
            );
            card.toggle(
                I18n.t("menu.functions.ac_snap_to"),
                (state: boolean) => {
                    State.acSnapTo = state;
                },
                undefined,
                true
            );
            card.toggle(
                I18n.t("menu.functions.ac_report_dead_body"),
                (state: boolean) => {
                    State.acReportDeadBody = state;
                },
                undefined,
                true
            );
            card.toggle(
                I18n.t("menu.functions.ac_exiled"),
                (state: boolean) => {
                    State.acExiled = state;
                },
                undefined,
                true
            );
            card.toggle(
                I18n.t("menu.functions.ac_play_animation"),
                (state: boolean) => {
                    State.acPlayAnimation = state;
                },
                undefined,
                true
            );
            card.toggle(
                I18n.t("menu.functions.ac_check_name"),
                (state: boolean) => {
                    State.acCheckName = state;
                },
                undefined,
                true
            );
            card.toggle(
                I18n.t("menu.functions.ac_set_level"),
                (state: boolean) => {
                    State.acSetLevel = state;
                },
                undefined,
                true
            );
        });
    }
}
