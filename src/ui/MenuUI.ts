import Java from "frida-java-bridge";

import { Composer, waitForInit } from "frida-java-menu";

import { Constants } from "../data/Constants";
import { createVelocityConfig } from "../data/LayoutConfig";

import { I18n } from "../i18n/I18n";

import { Logger } from "../logger/Logger";

import { VelocityLayout } from "./velocity/VelocityLayout";
import { DebugTab } from "./tabs/DebugTab";
import { MovementTab } from "./tabs/MovementTab";
import { ESPTab } from "./tabs/ESPTab";
import { RolesTab } from "./tabs/RolesTab";
import { ShipTab } from "./tabs/ShipTab";
import { ChatTab } from "./tabs/ChatTab";
import { HostTab } from "./tabs/HostTab";
import { PassiveTab } from "./tabs/PassiveTab";
import { OtherTab } from "./tabs/OtherTab";

export class MenuUI {
    private static readonly tag = "MenuUI";

    static layout: VelocityLayout;

    static init(): void {
        if (Java.available) {
            Java.perform(() => {
                waitForInit(MenuUI.build);
            });
            Logger.info(`[${this.tag}::init] Initialized`);
        }
    }

    private static build(): void {
        const layout = new VelocityLayout(createVelocityConfig());
        MenuUI.layout = layout;

        const title = I18n.t("menu.info.title");
        const desc = I18n.t("menu.info.desc", Constants.VERSION, Il2Cpp.application.version!);

        const composer = new Composer(title, desc, layout);
        composer.icon(Constants.MOD_MENU_ICON_URL, "Web");

        const movement = layout.addPage("movement", I18n.t("menu.velocity.pages.movement"), "➤", [I18n.t("menu.velocity.tabs.main")]);
        const esp = layout.addPage("esp", I18n.t("menu.velocity.pages.esp"), "◉", [I18n.t("menu.velocity.tabs.visuals"), I18n.t("menu.velocity.tabs.camera")]);
        const roles = layout.addPage("roles", I18n.t("menu.velocity.pages.roles"), "★", [I18n.t("menu.velocity.tabs.main")]);
        const ship = layout.addPage("ship", I18n.t("menu.velocity.pages.ship"), "▲", [
            I18n.t("menu.velocity.tabs.meeting"),
            I18n.t("menu.velocity.tabs.vents")
        ]);
        const chat = layout.addPage("chat", I18n.t("menu.velocity.pages.chat"), "✉", [I18n.t("menu.velocity.tabs.main")]);
        const host = layout.addPage("host", I18n.t("menu.velocity.pages.host"), "♛", [I18n.t("menu.velocity.tabs.main")]);
        const passive = layout.addPage("passive", I18n.t("menu.velocity.pages.passive"), "✦", [
            I18n.t("menu.velocity.tabs.general"),
            I18n.t("menu.velocity.tabs.extras")
        ]);
        const other = layout.addPage("other", I18n.t("menu.velocity.pages.other"), "☰", [I18n.t("menu.velocity.tabs.general")]);
        const debug = layout.addPage("debug", I18n.t("menu.velocity.pages.debug"), "⚙", [I18n.t("menu.velocity.tabs.system")]);

        MovementTab.draw(movement.tab(0));
        ESPTab.draw(esp.tab(0), esp.tab(1));
        RolesTab.draw(roles.tab(0));
        ShipTab.draw(ship.tab(0), ship.tab(1));
        ChatTab.draw(chat.tab(0));
        HostTab.draw(host.tab(0));
        PassiveTab.draw(passive.tab(0), passive.tab(1));
        OtherTab.draw(other.tab(0));
        DebugTab.draw(debug.tab(0));

        layout.finishBuild();
        composer.show();
    }
}
