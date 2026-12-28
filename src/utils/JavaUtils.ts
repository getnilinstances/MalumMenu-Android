import Java from "frida-java-bridge";

import { Logger } from "../logger/Logger";

export class JavaUtils {
    private static readonly tag = "JavaUtils";

    /** Exits the application with code 0 */
    static exitFromApp(): void {
        Java.perform(() => {
            Logger.debug(`[${this.tag}::exitFromApp] Exiting from app`);
            Java.use("java.lang.System").exit(0);
        });
    }

    /**
     * @note Use with Java.perform
     * @returns system language (like, "en", "ru")
     */
    static getSystemLocale(): string {
        const Locale = Java.use("java.util.Locale");
        const lang = Locale.getDefault().getLanguage().toLowerCase();
        Logger.debug(`[${this.tag}::getSystemLocale] Got locale from system: ${lang}`);
        return lang;
    }
}
