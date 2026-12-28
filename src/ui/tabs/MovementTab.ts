import { State } from "../../data/State";
import { I18n } from "../../i18n/I18n";
import type { M3Tab } from "../m3/M3Layout";

export class MovementTab {
    static draw(tab: M3Tab) {
        tab.card(I18n.t("menu.m3.cards.movement"), card => {
            card.toggle(I18n.t("menu.functions.noclip"), (state: boolean) => {
                State.noclip = state;
            });
        });

        tab.card(I18n.t("menu.m3.cards.speed"), card => {
            card.slider(I18n.t("menu.functions.speed_label"), 0, 20, State.speed, (value: number) => {
                State.speed = value;
            });
            card.toggle(I18n.t("menu.functions.custom_speed"), (state: boolean) => {
                State.customSpeed = state;
            });
        });

        tab.card(I18n.t("menu.m3.cards.cooldowns"), card => {
            card.toggle(I18n.t("menu.functions.no_ladder_cooldown"), (state: boolean) => {
                State.noLadderCooldown = state;
            });
            card.toggle(I18n.t("menu.functions.no_zipline_cooldown"), (state: boolean) => {
                State.noZiplineCooldown = state;
            });
        });
    }
}
