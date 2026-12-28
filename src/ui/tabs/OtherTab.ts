import { toast } from "frida-java-menu";

import { I18n } from "../../i18n/I18n";
import { JavaUtils } from "../../utils/JavaUtils";
import { Constants } from "../../data/Constants";
import type { VelocityTab } from "../velocity/VelocityLayout";

export class OtherTab {
    static draw(tab: VelocityTab) {
        const initialLocaleIndex = Math.max(0, I18n.supportedLocales.indexOf(I18n.getCurrentLocale()));

        tab.card(I18n.t("menu.velocity.cards.language"), card => {
            card.radioGroup(
                I18n.t("menu.other.language"),
                I18n.getLocalisedLanguages(),
                (index: number) => {
                    const selectedLocale = I18n.supportedLocales[index];
                    I18n.changeLocale(selectedLocale);
                    toast(I18n.t("menu.toasts.on_locale_changed", I18n.getLocalisedLanguages()[index]), 0);
                },
                initialLocaleIndex
            );
        });

        tab.card(I18n.t("menu.velocity.cards.links"), card => {
            card.button(I18n.t("menu.other.github_url"), () => JavaUtils.openURL(Constants.GITHUB_URL));
            card.button(I18n.t("menu.other.discord_url"), () => JavaUtils.openURL(Constants.DISCORD_URL));
            card.button(I18n.t("menu.other.pc_version_url"), () => JavaUtils.openURL(Constants.PC_VERSION_URL));
            card.button(I18n.t("menu.other.changelog"), () => JavaUtils.openURL(Constants.GITHUB_CHANGELOG_URL));
        });
    }
}
