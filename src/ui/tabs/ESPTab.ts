import { State } from "../../data/State";
import { I18n } from "../../i18n/I18n";
import { ModuleManager } from "../../core/ModuleManager";
import { PlayerModule } from "../../modules/Player";
import { UnityUtils } from "../../utils/UnityUtils";
import type { M3Tab } from "../m3/M3Layout";

export class ESPTab {
    static draw(tab: M3Tab) {
        tab.card(I18n.t("menu.m3.cards.player_info"), card => {
            card.toggle(I18n.t("menu.functions.see_player_info"), (state: boolean) => {
                State.seePlayerInfo = state;
            });
            card.toggle(I18n.t("menu.functions.see_roles"), (state: boolean) => {
                State.seeRoles = state;
            });
        });

        tab.card(I18n.t("menu.m3.cards.visibility"), card => {
            card.toggle(I18n.t("menu.functions.no_shadows"), (state: boolean) => {
                State.noShadows = state;
            });
            card.toggle(I18n.t("menu.functions.reveal_votes"), (state: boolean) => {
                State.revealVotes = state;
            });
            card.toggle(I18n.t("menu.functions.see_ghosts"), (state: boolean) => {
                State.seeGhosts = state;
            });
        });

        tab.card(I18n.t("menu.m3.cards.camera"), card => {
            card.slider(I18n.t("menu.functions.zoom_label"), 2, 30, State.zoom, (value: number) => {
                State.zoom = value;
                UnityUtils.run(() => ModuleManager.get(PlayerModule)?.changeZoom())();
            });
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
