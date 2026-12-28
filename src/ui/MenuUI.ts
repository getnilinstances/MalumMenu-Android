import Java from "frida-java-bridge";

import { Composer, waitForInit } from "frida-java-menu";

import { Constants } from "../data/Constants";
import { createM3Config } from "../data/LayoutConfig";

import { I18n } from "../i18n/I18n";

import { Logger } from "../logger/Logger";

import { M3Layout } from "./m3/M3Layout";
import { AnticheatTab } from "./tabs/AnticheatTab";
import { HostTab } from "./tabs/HostTab";
import { LobbyTab } from "./tabs/LobbyTab";
import { ShipTab } from "./tabs/ShipTab";
import { MovementTab } from "./tabs/MovementTab";
import { ESPTab } from "./tabs/ESPTab";
import { RolesTab } from "./tabs/RolesTab";
import { ChatTab } from "./tabs/ChatTab";
import { PassiveTab } from "./tabs/PassiveTab";

export class MenuUI {
    private static readonly tag = "MenuUI";

    static layout: M3Layout;

    static init(): void {
        if (Java.available) {
            Java.perform(() => {
                waitForInit(MenuUI.build);
            });
            Logger.info(`[${this.tag}::init] Initialized`);
        }
    }

    private static build(): void {
        let stage = "layout";
        let composer: Composer | undefined;

        try {
            const layout = new M3Layout(createM3Config());
            MenuUI.layout = layout;

            stage = "composer";
            const title = I18n.t("menu.info.title");
            const desc = I18n.t("menu.info.desc", Constants.VERSION, Il2Cpp.application.version!);

            composer = new Composer(title, desc, layout);
            composer.icon(Constants.MOD_MENU_ICON_BASE64, "Normal");

            stage = "anticheat";
            layout.addDestination("anticheat", "security", I18n.t("menu.m3.destinations.anticheat"), tab => AnticheatTab.draw(tab));
            stage = "host";
            layout.addDestination("host", "admin_panel_settings", I18n.t("menu.m3.destinations.host"), tab => HostTab.draw(tab));
            stage = "lobby";
            layout.addDestination("lobby", "groups", I18n.t("menu.m3.destinations.lobby"), tab => LobbyTab.draw(tab));
            stage = "ship";
            layout.addDestination("ship", "rocket_launch", I18n.t("menu.m3.destinations.ship"), tab => ShipTab.draw(tab));
            stage = "movement";
            layout.addDestination("movement", "directions_run", I18n.t("menu.m3.destinations.movement"), tab => MovementTab.draw(tab));
            stage = "esp";
            layout.addDestination("esp", "visibility", I18n.t("menu.m3.destinations.esp"), tab => ESPTab.draw(tab));
            stage = "roles";
            layout.addDestination("roles", "assignment_ind", I18n.t("menu.m3.destinations.roles"), tab => RolesTab.draw(tab));
            stage = "chat";
            layout.addDestination("chat", "chat", I18n.t("menu.m3.destinations.chat"), tab => ChatTab.draw(tab));
            stage = "passive";
            layout.addDestination("passive", "tune", I18n.t("menu.m3.destinations.passive"), tab => PassiveTab.draw(tab));

            stage = "finish";
            layout.finishBuild();
            stage = "show";
            composer.show();
        } catch (error) {
            Logger.errorToast(error, `Ethereal UI failed at ${stage}:`);
            try {
                if (composer && stage !== "show") composer.hide();
            } catch {
                // ignore cleanup failures
            }
        }
    }
}
