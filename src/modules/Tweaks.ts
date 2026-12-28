import { AssemblyHelper } from "../core/AssemblyHelper";
import { BaseModule } from "../core/BaseModule";
import { State } from "../data/State";
import { Logger } from "../logger/Logger";

/**
 * Client-side tweaks ported from Hydra-main:
 * - ShowGhosts (PlayerControl.set_Visible override)
 * - NoLadderCooldown / NoZiplineCooldown
 * - UnlimitedMeetings (EmergencyMinigame.Begin)
 * - NoShapeshiftAnimation (CmdCheckShapeshift / CmdCheckRevertShapeshift)
 * - InfiniteInteractionRange (RoleBehaviour / TrackerRole / DetectiveRole GetAbilityDistance)
 * - UnlockFPS (Application.targetFrameRate + QualitySettings.vSyncCount)
 */
export class TweaksModule extends BaseModule {
    public readonly name = "Tweaks";

    private PlayerControl?: Il2Cpp.Class;
    private EmergencyMinigame?: Il2Cpp.Class;
    private Minigame_Begin?: Il2Cpp.Method<void>;
    private EmergencyMinigame_Begin?: Il2Cpp.Method<void>;
    private Ladder_SetDestinationCooldown?: Il2Cpp.Method<void>;
    private Zipline_ResetTarget?: Il2Cpp.Method<void>;
    private PlayerControl_CmdCheckShapeshift?: Il2Cpp.Method<void>;
    private PlayerControl_CmdCheckRevertShapeshift?: Il2Cpp.Method<void>;
    private PlayerControl_SetVisible?: Il2Cpp.Method<void>;
    private abilityDistanceMethods: Il2Cpp.Method<number>[] = [];

    private GameManager?: Il2Cpp.Class;

    private Application?: Il2Cpp.Class;
    private QualitySettings?: Il2Cpp.Class;
    private fpsApplied = false;
    private previousVsyncCount = 1;

    private errorsLogged = new Set<string>();

    public init(): void {
        this.PlayerControl = AssemblyHelper.AssemblyCSharp.tryClass("PlayerControl") ?? undefined;

        this.minigameSetup();
        this.cooldownSetup();
        this.abilityRangeSetup();
        this.fpsSetup();

        this.PlayerControl_CmdCheckShapeshift = this.PlayerControl?.tryMethod<void>("CmdCheckShapeshift", 2) ?? undefined;
        this.PlayerControl_CmdCheckRevertShapeshift = this.PlayerControl?.tryMethod<void>("CmdCheckRevertShapeshift", 1) ?? undefined;
        this.PlayerControl_SetVisible = this.PlayerControl?.tryMethod<void>("set_Visible", 1) ?? undefined;

        this.GameManager = this.tryResolveClass(["GameManager"]);
    }

    private tryResolveClass(names: string[]): Il2Cpp.Class | undefined {
        for (const name of names) {
            const klass = AssemblyHelper.AssemblyCSharp.tryClass(name);
            if (klass) return klass;
        }
        return undefined;
    }

    private minigameSetup(): void {
        const minigame = this.tryResolveClass(["Minigame"]);
        this.EmergencyMinigame = this.tryResolveClass(["EmergencyMinigame", "AmongUs.EmergencyMinigame"]);

        const baseBegin = minigame?.tryMethod<void>("Begin") ?? null;
        this.Minigame_Begin = baseBegin ?? undefined;

        const emergencyBegin = this.EmergencyMinigame?.tryMethod<void>("Begin") ?? null;
        if (emergencyBegin && (!baseBegin || !emergencyBegin.virtualAddress.equals(baseBegin.virtualAddress))) {
            this.EmergencyMinigame_Begin = emergencyBegin;
        }
    }

    private cooldownSetup(): void {
        const ladder = this.tryResolveClass(["Ladder", "AmongUs.Ladder"]);
        this.Ladder_SetDestinationCooldown = ladder?.tryMethod<void>("SetDestinationCooldown") ?? undefined;

        const zipline = this.tryResolveClass(["ZiplineBehaviour", "AmongUs.ZiplineBehaviour"]);
        this.Zipline_ResetTarget = zipline?.tryMethod<void>("ResetTarget") ?? undefined;
    }

    private abilityRangeSetup(): void {
        const classNames = [
            ["RoleBehaviour", "AmongUs.GameOptions.RoleBehaviour"],
            ["TrackerRole", "AmongUs.GameOptions.TrackerRole"],
            ["DetectiveRole", "AmongUs.GameOptions.DetectiveRole"]
        ];

        for (const names of classNames) {
            const klass = this.tryResolveClass(names);
            const method = klass?.tryMethod<number>("GetAbilityDistance", 0) ?? null;
            if (method) this.abilityDistanceMethods.push(method);
        }
    }

    private fpsSetup(): void {
        this.Application = AssemblyHelper.CoreModule.tryClass("UnityEngine.Application") ?? undefined;
        this.QualitySettings = AssemblyHelper.CoreModule.tryClass("UnityEngine.QualitySettings") ?? undefined;

        if (!this.Application || !this.QualitySettings) {
            Logger.warn(`[${this.name}::init] Application/QualitySettings not found; Unlock FPS will be unavailable`);
        }
    }

    public override initHooks(): void {
        this.installMinigameHooks();
        this.installCooldownHooks();
        this.installShapeshiftHooks();
        this.installAbilityRangeHooks();
        this.installSeeGhostsHook();
    }

    private installMinigameHooks(): void {
        const module = this;

        const applyOnEmergency = (): void => {
            if (State.unlimitedMeetings) this.setUnlimitedMeetings(true);
        };

        if (this.EmergencyMinigame_Begin) {
            const method = this.EmergencyMinigame_Begin;
            const parameterCount = method.parameterCount;
            try {
                // @ts-ignore bridge types do not allow narrowing `this` in implementation callbacks
                method.implementation = function (this: Il2Cpp.Object, ...args: Il2Cpp.Parameter.Type[]): void {
                    try {
                        applyOnEmergency();
                    } catch (error) {
                        module.logError("EmergencyMinigame.Begin", error);
                    }
                    return this.method<void>("Begin", parameterCount).invoke(...args);
                };
            } catch (error) {
                Logger.warn(`[${module.name}::initHooks] Failed to hook EmergencyMinigame.Begin: ${error}`);
            }
        } else if (this.Minigame_Begin) {
            const method = this.Minigame_Begin;
            const parameterCount = method.parameterCount;
            try {
                // @ts-ignore bridge types do not allow narrowing `this` in implementation callbacks
                method.implementation = function (this: Il2Cpp.Object, ...args: Il2Cpp.Parameter.Type[]): void {
                    try {
                        if (module.EmergencyMinigame && this.class.name === module.EmergencyMinigame.name) {
                            applyOnEmergency();
                        }
                    } catch (error) {
                        module.logError("Minigame.Begin", error);
                    }
                    return this.method<void>("Begin", parameterCount).invoke(...args);
                };
            } catch (error) {
                Logger.warn(`[${module.name}::initHooks] Failed to hook Minigame.Begin: ${error}`);
            }
        }
    }

    private installCooldownHooks(): void {
        const module = this;

        if (this.Ladder_SetDestinationCooldown) {
            const method = this.Ladder_SetDestinationCooldown;
            const parameterCount = method.parameterCount;
            try {
                // @ts-ignore bridge types do not allow narrowing `this` in implementation callbacks
                method.implementation = function (this: Il2Cpp.Object, ...args: Il2Cpp.Parameter.Type[]): void {
                    this.method<void>("SetDestinationCooldown", parameterCount).invoke(...args);
                    if (State.noLadderCooldown) {
                        try {
                            const ownCooldown = this.tryField<number>("CoolDown");
                            if (ownCooldown) ownCooldown.value = 0;
                            const destination = this.tryField<Il2Cpp.Object>("Destination")?.value;
                            if (destination && !destination.isNull()) {
                                const destinationCooldown = destination.tryField<number>("CoolDown");
                                if (destinationCooldown) destinationCooldown.value = 0;
                            }
                        } catch (error) {
                            module.logError("Ladder.SetDestinationCooldown", error);
                        }
                    }
                };
            } catch (error) {
                Logger.warn(`[${module.name}::initHooks] Failed to hook Ladder.SetDestinationCooldown: ${error}`);
            }
        }

        if (this.Zipline_ResetTarget) {
            const method = this.Zipline_ResetTarget;
            const parameterCount = method.parameterCount;
            try {
                // @ts-ignore bridge types do not allow narrowing `this` in implementation callbacks
                method.implementation = function (this: Il2Cpp.Object, ...args: Il2Cpp.Parameter.Type[]): void {
                    this.method<void>("ResetTarget", parameterCount).invoke(...args);
                    if (State.noZiplineCooldown) {
                        try {
                            const console = this.tryField<Il2Cpp.Object>("lastUsedConsole")?.value;
                            if (console && !console.isNull()) {
                                const consoleCooldown = console.tryField<number>("CoolDown");
                                if (consoleCooldown) consoleCooldown.value = 0;
                                const destination = console.tryField<Il2Cpp.Object>("destination")?.value;
                                if (destination && !destination.isNull()) {
                                    const destinationCooldown = destination.tryField<number>("CoolDown");
                                    if (destinationCooldown) destinationCooldown.value = 0;
                                }
                            }
                        } catch (error) {
                            module.logError("ZiplineBehaviour.ResetTarget", error);
                        }
                    }
                };
            } catch (error) {
                Logger.warn(`[${module.name}::initHooks] Failed to hook ZiplineBehaviour.ResetTarget: ${error}`);
            }
        }
    }

    private installShapeshiftHooks(): void {
        const module = this;

        if (this.PlayerControl_CmdCheckShapeshift) {
            const method = this.PlayerControl_CmdCheckShapeshift;
            const parameterCount = method.parameterCount;
            try {
                // @ts-ignore bridge types do not allow narrowing `this` in implementation callbacks
                method.implementation = function (this: Il2Cpp.Object, target: Il2Cpp.Parameter.Type, shouldAnimate: boolean): void {
                    return this.method<void>("CmdCheckShapeshift", parameterCount).invoke(target, State.noShapeshiftAnimation ? false : shouldAnimate);
                };
            } catch (error) {
                Logger.warn(`[${module.name}::initHooks] Failed to hook CmdCheckShapeshift: ${error}`);
            }
        }

        if (this.PlayerControl_CmdCheckRevertShapeshift) {
            const method = this.PlayerControl_CmdCheckRevertShapeshift;
            const parameterCount = method.parameterCount;
            try {
                // @ts-ignore bridge types do not allow narrowing `this` in implementation callbacks
                method.implementation = function (this: Il2Cpp.Object, shouldAnimate: boolean): void {
                    return this.method<void>("CmdCheckRevertShapeshift", parameterCount).invoke(State.noShapeshiftAnimation ? false : shouldAnimate);
                };
            } catch (error) {
                Logger.warn(`[${module.name}::initHooks] Failed to hook CmdCheckRevertShapeshift: ${error}`);
            }
        }
    }

    private installAbilityRangeHooks(): void {
        for (const method of this.abilityDistanceMethods) {
            try {
                // @ts-ignore bridge types do not allow narrowing `this` in implementation callbacks
                method.implementation = function (this: Il2Cpp.Object): number {
                    if (State.infiniteInteractionRange) return 999;
                    return this.method<number>("GetAbilityDistance", 0).invoke();
                };
            } catch (error) {
                Logger.warn(`[${this.name}::initHooks] Failed to hook GetAbilityDistance: ${error}`);
            }
        }
    }

    private installSeeGhostsHook(): void {
        const module = this;
        if (!this.PlayerControl_SetVisible) return;

        try {
            // @ts-ignore bridge types do not allow narrowing `this` in implementation callbacks
            this.PlayerControl_SetVisible.implementation = function (this: Il2Cpp.Object, visible: boolean): void {
                try {
                    if (State.seeGhosts) {
                        const data = module.getMember<Il2Cpp.Object>(this, "Data", "get_Data");
                        const isDead = data?.tryField<boolean>("IsDead")?.value;
                        if (isDead) {
                            const cosmetics = module.getMember<Il2Cpp.Object>(this, "cosmetics", "get_cosmetics");
                            if (cosmetics) {
                                cosmetics.method<void>("set_Visible", 1).invoke(true);
                                return;
                            }
                        }
                    }
                } catch (error) {
                    module.logError("PlayerControl.set_Visible", error);
                }
                return this.method<void>("set_Visible", 1).invoke(visible);
            };
        } catch (error) {
            Logger.warn(`[${module.name}::initHooks] Failed to hook PlayerControl.set_Visible: ${error}`);
        }
    }

    /** Hydra's UnlimitedMeetings: set/restore RemainingEmergencies on the local player */
    public setUnlimitedMeetings(enabled: boolean): void {
        try {
            const localPlayer = this.getLocalPlayer();
            if (!localPlayer) return;

            if (enabled) {
                this.setRemainingEmergencies(localPlayer, 999999);
                return;
            }

            const defaultCount = this.getDefaultEmergencyMeetings();
            if (defaultCount !== undefined) this.setRemainingEmergencies(localPlayer, defaultCount);
        } catch (error) {
            this.logError("setUnlimitedMeetings", error);
        }
    }

    /** Hydra's UnlockFPS: unlimited target frame rate with vSync disabled while enabled */
    public setUnlockFps(enabled: boolean): void {
        if (!this.Application || !this.QualitySettings) return;

        try {
            if (enabled) {
                if (!this.fpsApplied) {
                    this.previousVsyncCount = this.QualitySettings.method<number>("get_vSyncCount", 0).invoke();
                    this.fpsApplied = true;
                }
                this.QualitySettings.method<void>("set_vSyncCount", 1).invoke(0);
                this.Application.method<void>("set_targetFrameRate", 1).invoke(-1);
            } else {
                this.Application.method<void>("set_targetFrameRate", 1).invoke(60);
                if (this.fpsApplied) {
                    this.QualitySettings.method<void>("set_vSyncCount", 1).invoke(this.previousVsyncCount);
                    this.fpsApplied = false;
                }
            }
        } catch (error) {
            this.logError("setUnlockFps", error);
        }
    }

    private getLocalPlayer(): Il2Cpp.Object | undefined {
        const localPlayer = this.PlayerControl?.tryField<Il2Cpp.Object>("LocalPlayer")?.value;
        if (!localPlayer || localPlayer.isNull()) return undefined;
        return localPlayer;
    }

    private setRemainingEmergencies(localPlayer: Il2Cpp.Object, value: number): void {
        const field = localPlayer.tryField<number>("RemainingEmergencies");
        if (field) {
            field.value = value;
            return;
        }
        localPlayer.tryMethod<void>("set_RemainingEmergencies", 1)?.invoke(value);
    }

    private getDefaultEmergencyMeetings(): number | undefined {
        try {
            const gameManager = this.GameManager?.tryField<Il2Cpp.Object>("Instance")?.value;
            if (!gameManager || gameManager.isNull()) return undefined;

            const logicOptions = this.getMember<Il2Cpp.Object>(gameManager, "LogicOptions", "get_LogicOptions");
            if (!logicOptions) return undefined;

            const result = logicOptions.tryMethod<number>("GetNumEmergencyMeetings", 0)?.invoke();
            return typeof result === "number" ? result : undefined;
        } catch (error) {
            this.logError("getDefaultEmergencyMeetings", error);
            return undefined;
        }
    }

    private getMember<T extends Il2Cpp.Field.Type>(object: Il2Cpp.Object | undefined, fieldName: string, getterName?: string): T | undefined {
        if (!object || object.isNull()) return undefined;

        try {
            const field = object.tryField<T>(fieldName);
            if (field) {
                const value = field.value;
                if (!this.isNullValue(value)) return value;
            }
        } catch {
            // Fall back to getter
        }

        if (getterName) {
            try {
                const getter = object.tryMethod<T>(getterName);
                if (getter) {
                    const value = getter.invoke();
                    if (!this.isNullValue(value)) return value;
                }
            } catch {
                // ignore
            }
        }

        return undefined;
    }

    private isNullValue(value: unknown): boolean {
        if (value === null || value === undefined) return true;
        if (value instanceof Il2Cpp.Object || value instanceof Il2Cpp.String || value instanceof Il2Cpp.Array) return value.isNull();
        return false;
    }

    private logError(context: string, error: unknown): void {
        if (this.errorsLogged.has(context)) return;
        this.errorsLogged.add(context);
        Logger.warn(`[${this.name}::${context}] ${error instanceof Error ? error.message : String(error)}`);
    }
}
