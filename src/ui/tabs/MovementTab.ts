import { State } from "../../data/State";
import { I18n } from "../../i18n/I18n";
import type { VelocityTab } from "../velocity/VelocityLayout";

export class MovementTab {
    static draw(tab: VelocityTab) {
        tab.card(I18n.t("menu.velocity.cards.movement"), card => {
            card.toggle(I18n.t("menu.functions.noclip"), (state: boolean) => {
                State.noclip = state;
            });
        });

        tab.card(I18n.t("menu.velocity.cards.speed"), card => {
            card.seekbar(
                I18n.t("menu.functions.speed_val"),
                20,
                0,
                (value: number) => {
                    State.speed = value;
                },
                State.speed
            );

            card.toggle(I18n.t("menu.functions.custom_speed"), (state: boolean) => {
                State.customSpeed = state;
            });
        });

        // Hydra-inspired: NoLadderCooldown / NoZiplineCooldown
        tab.card(I18n.t("menu.velocity.cards.cooldowns"), card => {
            card.toggle(I18n.t("menu.functions.no_ladder_cooldown"), (state: boolean) => {
                State.noLadderCooldown = state;
            });

            card.toggle(I18n.t("menu.functions.no_zipline_cooldown"), (state: boolean) => {
                State.noZiplineCooldown = state;
            });
        });
    }
}
