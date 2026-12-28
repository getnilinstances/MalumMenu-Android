import { Logger } from "../logger/Logger";

export class UnityUtils {
    private static readonly tag = "UnityUtils";

    static init(): void {
        Logger.info(`[${this.tag}::init] Initialized`);
    }

    /** Schedules an action on the Unity main thread (Il2Cpp.perform main) */
    static run<T extends unknown[]>(action: (...args: T) => void): (...args: T) => void {
        return (...args: T) => {
            Il2Cpp.perform(() => action(...args), "main").catch(error => Logger.error(`[${this.tag}::run] ${error}`));
        };
    }

    /** Runs a callback on the Unity main thread */
    static runInMain<T>(block: () => T | Promise<T>): Promise<T> {
        return Il2Cpp.perform(block, "main");
    }
}
