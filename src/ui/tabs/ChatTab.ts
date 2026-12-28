import { I18n } from "../../i18n/I18n";
import { State } from "../../data/State";
import type { VelocityTab } from "../velocity/VelocityLayout";

export class ChatTab {
    static draw(tab: VelocityTab) {
        tab.card(I18n.t("menu.velocity.cards.chat"), card => {
            card.toggle(I18n.t("menu.functions.enable_chat"), (state: boolean) => {
                State.enableChat = state;
            });
        });
    }
}
