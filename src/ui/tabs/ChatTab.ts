import { I18n } from "../../i18n/I18n";
import { State } from "../../data/State";
import type { M3Tab } from "../m3/M3Layout";

export class ChatTab {
    static draw(tab: M3Tab) {
        tab.card(I18n.t("menu.m3.cards.chat"), card => {
            card.toggle(I18n.t("menu.functions.enable_chat"), (state: boolean) => {
                State.enableChat = state;
            });
        });
    }
}
