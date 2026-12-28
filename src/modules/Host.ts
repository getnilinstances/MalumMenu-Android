import { AssemblyHelper } from "../core/AssemblyHelper";
import { BaseModule } from "../core/BaseModule";
import { Logger } from "../logger/Logger";
import { State } from "../data/State";

export class HostModule extends BaseModule {
    public readonly name = "Host";

    // Classes
    private AmongUsClient!: Il2Cpp.Class;
    private MeetingHud!: Il2Cpp.Class;
    private PlayerControl!: Il2Cpp.Class;
    private VoterState!: Il2Cpp.Class;

    private Joined!: Il2Cpp.ValueType;

    // Methods
    private PlayerControl_SetKillTimer!: Il2Cpp.Method;

    // Optional classes/methods for Hydra-inspired host toggles
    private GameManager?: Il2Cpp.Class;
    private VentilationSystem?: Il2Cpp.Class;
    private GameManager_RpcEndGame?: Il2Cpp.Method<void>;
    private PlayerControl_ReportDeadBody?: Il2Cpp.Method<void>;
    private PlayerControl_CheckUseZipline?: Il2Cpp.Method<void>;
    private PlayerControl_CheckSporeTrigger?: Il2Cpp.Method<void>;
    private VentilationSystem_PerformVentOp?: Il2Cpp.Method<void>;
    private readonly blockedVentOperations = new Set<number>();

    public init(): void {
        this.AmongUsClient = AssemblyHelper.AssemblyCSharp.class("AmongUsClient");
        this.MeetingHud = AssemblyHelper.AssemblyCSharp.class("MeetingHud");
        this.PlayerControl = AssemblyHelper.AssemblyCSharp.class("PlayerControl");
        this.VoterState = this.MeetingHud.nested("VoterState");

        // Nested enum
        const GameStates = AssemblyHelper.AssemblyCSharp.class("InnerNet.InnerNetClient").nested("GameStates");
        this.Joined = GameStates.field<Il2Cpp.ValueType>("Joined").value;

        this.PlayerControl_SetKillTimer = this.PlayerControl.method<void>("SetKillTimer");

        this.initHydraHostToggles();
    }

    /** Resolves optional classes/methods used by Hydra-inspired host toggles */
    private initHydraHostToggles(): void {
        this.GameManager = AssemblyHelper.AssemblyCSharp.tryClass("GameManager") ?? undefined;
        this.VentilationSystem = AssemblyHelper.AssemblyCSharp.tryClass("VentilationSystem") ?? undefined;

        this.GameManager_RpcEndGame = this.GameManager?.tryMethod<void>("RpcEndGame") ?? undefined;
        this.PlayerControl_ReportDeadBody = this.PlayerControl.tryMethod<void>("ReportDeadBody") ?? undefined;
        this.PlayerControl_CheckUseZipline = this.PlayerControl.tryMethod<void>("CheckUseZipline") ?? undefined;
        this.PlayerControl_CheckSporeTrigger = this.PlayerControl.tryMethod<void>("CheckSporeTrigger") ?? undefined;
        this.VentilationSystem_PerformVentOp = this.VentilationSystem?.tryMethod<void>("PerformVentOp") ?? undefined;

        const operationEnum = this.VentilationSystem?.tryNested("Operation");
        for (const name of ["StartCleaning", "StopCleaning", "BootImpostors"]) {
            try {
                const field = operationEnum?.tryField<Il2Cpp.ValueType>(name);
                if (field) this.blockedVentOperations.add(field.value.field<number>("value__").value);
            } catch {
                // Skip unreadable enum member
            }
        }

        if (this.blockedVentOperations.size === 0 && this.VentilationSystem_PerformVentOp) {
            Logger.warn(`[${this.name}::initHydraHostToggles] VentilationSystem.Operation values not found; Disable Vent Clean may not work`);
        }
    }

    public override initHooks(): void {
        const module = this;

        //@ts-ignore
        this.PlayerControl_SetKillTimer.implementation = function (time: number): void {
            if (!State.noKillCooldown) {
                return this.method<void>("SetKillTimer").invoke(time);
            }

            const amongUsClientInstance = module.AmongUsClient.field<Il2Cpp.Object>("Instance").value;
            if (amongUsClientInstance.isNull()) {
                Logger.warn(`[${module.name}::PlayerControl_SetKillTimer] AmongUsClient.Instance is null`);
                return this.method<void>("SetKillTimer").invoke(time);
            }

            const amHost = amongUsClientInstance.method<boolean>("get_AmHost").invoke();
            if (!amHost) {
                return this.method<void>("SetKillTimer").invoke(time);
            }

            const amOwner = this.method<boolean>("get_AmOwner").invoke();
            if (!amOwner) {
                return this.method<void>("SetKillTimer").invoke(time);
            }

            return this.method<void>("SetKillTimer").invoke(0);
        };

        this.initHydraHostHooks();
    }

    /** Hydra-inspired host/lobby toggles: DisableGameEnd, DisableMeetings, DisableVentClean, DisableZipline, DisableSporeTriggers */
    private initHydraHostHooks(): void {
        const module = this;

        const installSkipHook = (method: Il2Cpp.Method<void> | undefined, methodName: string, shouldBlock: () => boolean): void => {
            if (!method) return;

            const parameterCount = method.parameterCount;
            try {
                // @ts-ignore bridge types do not allow narrowing `this` in implementation callbacks
                method.implementation = function (this: Il2Cpp.Object, ...args: Il2Cpp.Parameter.Type[]): void {
                    if (shouldBlock()) return;
                    return this.method<void>(methodName, parameterCount).invoke(...args);
                };
            } catch (error) {
                Logger.warn(`[${module.name}::initHydraHostHooks] Failed to hook ${methodName}: ${error}`);
            }
        };

        installSkipHook(this.GameManager_RpcEndGame, "RpcEndGame", () => State.noGameEnd);
        installSkipHook(this.PlayerControl_ReportDeadBody, "ReportDeadBody", () => State.disableMeetings);
        installSkipHook(this.PlayerControl_CheckUseZipline, "CheckUseZipline", () => State.disableZipline);
        installSkipHook(this.PlayerControl_CheckSporeTrigger, "CheckSporeTrigger", () => State.disableSporeTriggers);

        if (this.VentilationSystem_PerformVentOp) {
            const method = this.VentilationSystem_PerformVentOp;
            const parameterCount = method.parameterCount;
            try {
                // @ts-ignore bridge types do not allow narrowing `this` in implementation callbacks
                method.implementation = function (this: Il2Cpp.Object, ...args: Il2Cpp.Parameter.Type[]): void {
                    if (State.disableVentClean && module.isBlockedVentOperation(args[0])) return;
                    return this.method<void>("PerformVentOp", parameterCount).invoke(...args);
                };
            } catch (error) {
                Logger.warn(`[${module.name}::initHydraHostHooks] Failed to hook PerformVentOp: ${error}`);
            }
        }
    }

    private isBlockedVentOperation(operation: Il2Cpp.Parameter.Type | undefined): boolean {
        if (operation === undefined) return false;

        try {
            let value: number | undefined;
            if (operation instanceof Il2Cpp.ValueType) value = operation.field<number>("value__").value;
            else if (typeof operation === "number") value = operation;
            return value !== undefined && this.blockedVentOperations.has(value);
        } catch {
            return false;
        }
    }

    public forceStartGame(): void {
        const module = this;

        const amongUsClientInstance = module.AmongUsClient.field<Il2Cpp.Object>("Instance").value;
        if (amongUsClientInstance.isNull()) {
            Logger.warn(`[${module.name}::forceStartGame] AmongUsClient.Instance is null`);
            return;
        }

        const amHost = amongUsClientInstance.method<boolean>("get_AmHost").invoke();
        if (!amHost) {
            return;
        }

        const gameState = amongUsClientInstance.field<Il2Cpp.ValueType>("GameState").value;
        const gameStateValue = gameState.field<number>("value__").value;
        const joinedValue = module.Joined.field<number>("value__").value;
        if (!(gameStateValue == joinedValue)) {
            Logger.debug(`[${module.name}::forceStartGame] Not in lobby`);
            return;
        }

        amongUsClientInstance.method<void>("StartGame").invoke();
        Logger.debug(`[${module.name}::forceStartGame] Force started game`);
    }

    public skipMeeting(): void {
        const module = this;

        const amongUsClientInstance = module.AmongUsClient.field<Il2Cpp.Object>("Instance").value;
        if (amongUsClientInstance.isNull()) {
            Logger.warn(`[${module.name}::skipMeeting] AmongUsClient.Instance is null`);
            return;
        }

        const amHost = amongUsClientInstance.method<boolean>("get_AmHost").invoke();
        if (!amHost) {
            return;
        }

        const MeetingHudInstance = module.MeetingHud.field<Il2Cpp.Object>("Instance").value;
        if (MeetingHudInstance.isNull()) {
            Logger.debug(`[${module.name}::skipMeeting] Not in a meeting`);
            return;
        }

        const voterStates = Il2Cpp.array(module.VoterState, []);
        // private void RpcVotingComplete(VoterState[] states, NetworkedPlayerInfo exiled, bool tie, bool wasOverruled, ushort overruleNonce)
        MeetingHudInstance.method<void>("RpcVotingComplete").invoke(voterStates, NULL, false, false, 0);
        Logger.debug(`[${module.name}::skipMeeting] Skipped meeting`);
    }
}
