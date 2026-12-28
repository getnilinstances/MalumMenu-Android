import { State } from "../../data/State";
import { I18n } from "../../i18n/I18n";
import { ModuleManager } from "../../core/ModuleManager";
import { PlayerModule } from "../../modules/Player";
import { UnityUtils } from "../../utils/UnityUtils";
import type { VelocityTab } from "../velocity/VelocityLayout";

export class ESPTab {
    static draw(visuals: VelocityTab, camera: VelocityTab) {
        visuals.card(I18n.t("menu.velocity.cards.player_info"), card => {
            card.toggle(I18n.t("menu.functions.see_player_info"), (state: boolean) => {
                State.seePlayerInfo = state;
            });

            card.toggle(I18n.t("menu.functions.see_roles"), (state: boolean) => {
                State.seeRoles = state;
            });
        });

        visuals.card(I18n.t("menu.velocity.cards.visibility"), card => {
            card.toggle(I18n.t("menu.functions.no_shadows"), (state: boolean) => {
                State.noShadows = state;
            });

            card.toggle(I18n.t("menu.functions.reveal_votes"), (state: boolean) => {
                State.revealVotes = state;
            });

            // Hydra-inspired: ShowGhosts
            card.toggle(I18n.t("menu.functions.see_ghosts"), (state: boolean) => {
                State.seeGhosts = state;
            });
        });

        camera.card(I18n.t("menu.velocity.cards.camera"), card => {
            card.seekbar(
                I18n.t("menu.functions.zoom_val"),
                30,
                2,
                UnityUtils.run((value: number) => {
                    State.zoom = value;
                    ModuleManager.get(PlayerModule)?.changeZoom();
                }),
                State.zoom
            );

            card.toggle(
                I18n.t("menu.functions.custom_zoom"),
                UnityUtils.run((state: boolean) => {
                    State.customZoom = state;
                    ModuleManager.get(PlayerModule)?.changeZoom();
                })
            );
        });
    }
}
