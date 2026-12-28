import { AssemblyHelper } from "../core/AssemblyHelper";
import { BaseModule } from "../core/BaseModule";
import { Logger } from "../logger/Logger";
import { State } from "../data/State";

/**
 * Host-only backend (original HostModule + Hydra-main host modules):
 *  - No Kill Cooldown (host gated)
 *  - Force Start Game / Skip Meeting (host gated actions)
 *  - Disable Game End / Disable Meetings / Disable Vent Clean / Disable Zipline / Disable Spore Triggers
 *  - Ban Mid Game (InnerNetClient.CanBan)
 *  - Block Low Levels (PlayerControl.SetLevel)
 *  - Flip Skeld (swap ShipPrefabs 0 <-> 3)
 *  - Assign Role (LogicRoleSelectionNormal.AssignRolesFromList)
 */
export class HostModule extends BaseModule {
    public readonly name = "Host";

    private AmongUsClient!: Il2Cpp.Class;
    private MeetingHud!: Il2Cpp.Class;
    private PlayerControl!: Il2Cpp.Class;
    private VoterState!: Il2Cpp.Class;

    private Joined!: Il2Cpp.ValueType;

    private PlayerControl_SetKillTimer!: Il2Cpp.Method;

    private InnerNetClient?: Il2Cpp.Class;
    private VentilationSystem?: Il2Cpp.Class;
    private RoleSelection?: Il2Cpp.Class;
    private RoleTypes?: Il2Cpp.Class;

    private GameManager_RpcEndGame?: Il2Cpp.Method<void>;
    private PlayerControl_ReportDeadBody?: Il2Cpp.Method<void>;
    private PlayerControl_CheckUseZipline?: Il2Cpp.Method<void>;
    private PlayerControl_CheckSporeTrigger?: Il2Cpp.Method<void>;
    private VentilationSystem_PerformVentOp?: Il2Cpp.Method<void>;
    private InnerNetClient_CanBan?: Il2Cpp.Method<boolean>;
    private PlayerControl_SetLevel?: Il2Cpp.Method<void>;
    private PlayerControl_RpcSetRole?: Il2Cpp.Method<void>;
    private RoleSelection_AssignRolesFromList?: Il2Cpp.Method<void>;

    private blockedVentOperations = new Set<number>();
    private skeldFlipped = false;
    private errorsLogged = new Set<string>();

    public init(): void {
        this.AmongUsClient = AssemblyHelper.AssemblyCSharp.class("AmongUsClient");
        this.MeetingHud = AssemblyHelper.AssemblyCSharp.class("MeetingHud");
        this.PlayerControl = AssemblyHelper.AssemblyCSharp.class("PlayerControl");
        this.VoterState = this.MeetingHud.nested("VoterState");

        const GameStates = AssemblyHelper.AssemblyCSharp.class("InnerNet.InnerNetClient").nested("GameStates");
        this.Joined = GameStates.field<Il2Cpp.ValueType>("Joined").value;

        this.PlayerControl_SetKillTimer = this.PlayerControl.method<void>("SetKillTimer");

        this.initHostFeatures();
    }

    private tryResolveClass(names: string[]): Il2Cpp.Class | undefined {
        for (const name of names) {
            const klass = AssemblyHelper.AssemblyCSharp.tryClass(name);
            if (klass) return klass;
        }
        return undefined;
    }

    private initHostFeatures(): void {
        this.InnerNetClient = this.tryResolveClass(["InnerNet.InnerNetClient"]);
        this.VentilationSystem = this.tryResolveClass(["VentilationSystem"]);
        this.GameManager_RpcEndGame = this.tryResolveClass(["GameManager"])?.tryMethod<void>("RpcEndGame") ?? undefined;

        this.PlayerControl_ReportDeadBody = this.PlayerControl.tryMethod<void>("ReportDeadBody") ?? undefined;
        this.PlayerControl_CheckUseZipline = this.PlayerControl.tryMethod<void>("CheckUseZipline") ?? undefined;
        this.PlayerControl_CheckSporeTrigger = this.PlayerControl.tryMethod<void>("CheckSporeTrigger") ?? undefined;
        this.PlayerControl_SetLevel = this.PlayerControl.tryMethod<void>("SetLevel", 1) ?? undefined;
        this.PlayerControl_RpcSetRole = this.PlayerControl.tryMethod<void>("RpcSetRole", 1) ?? undefined;

        this.VentilationSystem_PerformVentOp = this.VentilationSystem?.tryMethod<void>("PerformVentOp") ?? undefined;
        this.InnerNetClient_CanBan = this.InnerNetClient?.tryMethod<boolean>("get_CanBan", 0) ?? undefined;

        this.RoleSelection = this.tryResolveClass(["LogicRoleSelectionNormal", "AmongUs.GameOptions.LogicRoleSelectionNormal"]);
        this.RoleSelection_AssignRolesFromList = this.RoleSelection?.tryMethod<void>("AssignRolesFromList", 3) ?? undefined;
        this.RoleTypes = this.tryResolveClass(["AmongUs.GameOptions.RoleTypes", "RoleTypes"]);

        const operationEnum = this.VentilationSystem?.tryNested("Operation");
        for (const name of ["StartCleaning", "StopCleaning", "BootImpostors"]) {
            try {
                const field = operationEnum?.tryField<Il2Cpp.ValueType>(name);
                if (field) this.blockedVentOperations.add(field.value.field<number>("value__").value);
            } catch {
                // Skip unreadable enum member
            }
        }
    }

    public override initHooks(): void {
        const module = this;

        //@ts-ignore
        this.PlayerControl_SetKillTimer.implementation = function (time: number): void {
            if (!State.noKillCooldown) {
                return this.method<void>("SetKillTimer").invoke(time);
            }

            const amongUsClientInstance = module.getAmongUsClient();
            if (!amongUsClientInstance || !module.isHost(amongUsClientInstance)) {
                return this.method<void>("SetKillTimer").invoke(time);
            }

            const amOwner = this.method<boolean>("get_AmOwner").invoke();
            if (!amOwner) {
                return this.method<void>("SetKillTimer").invoke(time);
            }

            return this.method<void>("SetKillTimer").invoke(0);
        };

        this.initHostHooks();
    }

    private initHostHooks(): void {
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
                Logger.warn(`[${module.name}::initHostHooks] Failed to hook ${methodName}: ${error}`);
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
                Logger.warn(`[${module.name}::initHostHooks] Failed to hook PerformVentOp: ${error}`);
            }
        }

        // Hydra: BanMidGame (InnerNetClient.CanBan -> AmHost while enabled)
        if (this.InnerNetClient_CanBan) {
            const method = this.InnerNetClient_CanBan;
            try {
                // @ts-ignore bridge types do not allow narrowing `this` in implementation callbacks
                method.implementation = function (this: Il2Cpp.Object): boolean {
                    if (State.banMidGame) {
                        return module.isHost(this);
                    }
                    return this.method<boolean>("get_CanBan", 0).invoke();
                };
            } catch (error) {
                Logger.warn(`[${module.name}::initHostHooks] Failed to hook InnerNetClient.CanBan: ${error}`);
            }
        }

        // Hydra: BlockLowLevels (PlayerControl.SetLevel host kick)
        if (this.PlayerControl_SetLevel) {
            const method = this.PlayerControl_SetLevel;
            const parameterCount = method.parameterCount;
            try {
                // @ts-ignore bridge types do not allow narrowing `this` in implementation callbacks
                method.implementation = function (this: Il2Cpp.Object, ...args: Il2Cpp.Parameter.Type[]): void {
                    try {
                        if (State.blockLowLevels) module.checkBlockLowLevel(this, args[0]);
                    } catch (error) {
                        module.logError("BlockLowLevels", error);
                    }
                    return this.method<void>("SetLevel", parameterCount).invoke(...args);
                };
            } catch (error) {
                Logger.warn(`[${module.name}::initHostHooks] Failed to hook PlayerControl.SetLevel: ${error}`);
            }
        }

        // Hydra: AssignRoles (LogicRoleSelectionNormal.AssignRolesFromList)
        if (this.RoleSelection_AssignRolesFromList) {
            const method = this.RoleSelection_AssignRolesFromList;
            const parameterCount = method.parameterCount;
            try {
                // @ts-ignore bridge types do not allow narrowing `this` in implementation callbacks
                method.implementation = function (
                    this: Il2Cpp.Object,
                    players: Il2Cpp.Object,
                    roleList: Il2Cpp.Object,
                    rolesAssigned: Il2Cpp.Reference<number>
                ): void {
                    try {
                        module.tryAssignSelfRole(players, roleList, rolesAssigned);
                    } catch (error) {
                        module.logError("AssignRoles", error);
                    }
                    return this.method<void>("AssignRolesFromList", parameterCount).invoke(players, roleList, rolesAssigned);
                };
            } catch (error) {
                Logger.warn(`[${module.name}::initHostHooks] Failed to hook AssignRolesFromList: ${error}`);
            }
        }
    }

    private getAmongUsClient(): Il2Cpp.Object | undefined {
        const instance = this.AmongUsClient.tryField<Il2Cpp.Object>("Instance")?.value;
        if (!instance || instance.isNull()) return undefined;
        return instance;
    }

    private isHost(client: Il2Cpp.Object): boolean {
        try {
            return client.method<boolean>("get_AmHost").invoke();
        } catch {
            return false;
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

    private checkBlockLowLevel(player: Il2Cpp.Object, levelArg: Il2Cpp.Parameter.Type | undefined): void {
        if (typeof levelArg !== "number") return;

        const localPlayer = this.PlayerControl.tryField<Il2Cpp.Object>("LocalPlayer")?.value;
        if (localPlayer && !localPlayer.isNull() && player.handle.equals(localPlayer.handle)) return;

        const client = this.getAmongUsClient();
        if (!client || !this.isHost(client)) return;
        if (levelArg >= State.blockLowLevelsMin) return;

        const ownerId = player.tryField<number>("OwnerId")?.value;
        if (ownerId === undefined) return;

        Logger.debug(`[${this.name}::BlockLowLevels] Kicking low level player (level ${levelArg} < ${State.blockLowLevelsMin})`);
        client.method<void>("KickPlayer", 2).invoke(ownerId, false);
    }

    private getAssignedRoleValue(): Il2Cpp.ValueType | undefined {
        try {
            const field = this.RoleTypes?.tryField<Il2Cpp.ValueType>(State.assignedRole);
            return field?.value;
        } catch {
            return undefined;
        }
    }

    private tryAssignSelfRole(players: Il2Cpp.Object, roleList: Il2Cpp.Object, rolesAssigned: Il2Cpp.Reference<number>): void {
        if (!State.assignRoles) return;

        const client = this.getAmongUsClient();
        if (!client || !this.isHost(client)) return;

        const localPlayer = this.PlayerControl.tryField<Il2Cpp.Object>("LocalPlayer")?.value;
        if (!localPlayer || localPlayer.isNull()) return;

        const localData = localPlayer.tryMethod<Il2Cpp.Object>("get_Data")?.invoke();
        if (!localData || localData.isNull()) return;

        const assignedRole = this.getAssignedRoleValue();
        if (!assignedRole) return;

        const playerCount = players.method<number>("get_Count").invoke();
        let playerIndex = -1;
        for (let i = 0; i < playerCount; i++) {
            const item = players.method<Il2Cpp.Object>("get_Item", 1).invoke(i);
            if (item && !item.isNull() && item.handle.equals(localData.handle)) {
                playerIndex = i;
                break;
            }
        }
        if (playerIndex === -1) return;

        players.method<void>("RemoveAt", 1).invoke(playerIndex);

        const roleCount = roleList.method<number>("get_Count").invoke();
        const wantedValue = assignedRole.field<number>("value__").value;
        let roleIndex = -1;
        for (let i = 0; i < roleCount; i++) {
            const role = roleList.method<Il2Cpp.ValueType>("get_Item", 1).invoke(i);
            if (role.field<number>("value__").value === wantedValue) {
                roleIndex = i;
                break;
            }
        }
        if (roleIndex !== -1) roleList.method<void>("RemoveAt", 1).invoke(roleIndex);

        if (this.PlayerControl_RpcSetRole) {
            this.PlayerControl_RpcSetRole.invoke(localPlayer, assignedRole);
            try {
                rolesAssigned.value = rolesAssigned.value + 1;
            } catch {
                // role count is still valid for gameplay in most versions
            }
        }
    }

    /** Returns the RoleTypes enum member names available for AssignRoles (Hydra host feature) */
    public getAssignableRoles(): string[] {
        try {
            if (!this.RoleTypes) return ["Crewmate", "Impostor"];
            const names: string[] = [];
            for (const field of this.RoleTypes.fields) {
                if (field.name === "value__" || !field.isStatic) continue;
                names.push(field.name);
            }
            return names.length > 0 ? names : ["Crewmate", "Impostor"];
        } catch {
            return ["Crewmate", "Impostor"];
        }
    }

    /** Hydra: FlipSkeld — swaps ShipPrefabs[0] (Skeld) and ShipPrefabs[3] (Dleks) while enabled */
    public setFlipSkeld(enabled: boolean): void {
        try {
            const client = this.getAmongUsClient();
            if (!client) return;
            const prefabs = client.tryField<Il2Cpp.Object>("ShipPrefabs")?.value;
            if (!prefabs || prefabs.isNull()) return;

            if (enabled === this.skeldFlipped) return;
            this.swapShipPrefabs(prefabs);
            this.skeldFlipped = enabled;
        } catch (error) {
            this.logError("FlipSkeld", error);
        }
    }

    public restoreFlipSkeld(): void {
        if (this.skeldFlipped) this.setFlipSkeld(false);
    }

    private swapShipPrefabs(prefabs: Il2Cpp.Object): void {
        if (prefabs instanceof Il2Cpp.Array) {
            const array = prefabs as unknown as Il2Cpp.Array<Il2Cpp.Object>;
            const temp = array.get(3);
            array.set(3, array.get(0));
            array.set(0, temp);
            return;
        }

        const getItem = prefabs.tryMethod<Il2Cpp.Object>("get_Item", 1);
        const setItem = prefabs.tryMethod<void>("set_Item", 2);
        if (!getItem || !setItem) throw new Error("Unsupported ShipPrefabs container");

        const temp = getItem.invoke(3);
        setItem.invoke(3, getItem.invoke(0));
        setItem.invoke(0, temp);
    }

    public forceStartGame(): void {
        const module = this;

        const amongUsClientInstance = module.getAmongUsClient();
        if (!amongUsClientInstance) {
            Logger.warn(`[${module.name}::forceStartGame] AmongUsClient.Instance is null`);
            return;
        }

        if (!module.isHost(amongUsClientInstance)) {
            return;
        }

        const gameState = amongUsClientInstance.field<Il2Cpp.ValueType>("GameState").value;
        const gameStateValue = gameState.field<number>("value__").value;
        const joinedValue = module.Joined.field<number>("value__").value;
        if (gameStateValue != joinedValue) {
            Logger.debug(`[${module.name}::forceStartGame] Not in lobby`);
            return;
        }

        amongUsClientInstance.method<void>("StartGame").invoke();
        Logger.debug(`[${module.name}::forceStartGame] Force started game`);
    }

    public skipMeeting(): void {
        const module = this;

        const amongUsClientInstance = module.getAmongUsClient();
        if (!amongUsClientInstance || !module.isHost(amongUsClientInstance)) {
            return;
        }

        const MeetingHudInstance = module.MeetingHud.field<Il2Cpp.Object>("Instance").value;
        if (MeetingHudInstance.isNull()) {
            Logger.debug(`[${module.name}::skipMeeting] Not in a meeting`);
            return;
        }

        const voterStates = Il2Cpp.array(module.VoterState, []);
        MeetingHudInstance.method<void>("RpcVotingComplete").invoke(voterStates, NULL, false, false, 0);
        Logger.debug(`[${module.name}::skipMeeting] Skipped meeting`);
    }

    /** Host-only meeting action (ported from ShipModule; non-host fallback removed) */
    public callMeeting(): void {
        const module = this;

        const ShipStatus = AssemblyHelper.AssemblyCSharp.tryClass("ShipStatus");
        const HudManager = AssemblyHelper.AssemblyCSharp.tryClass("HudManager");
        const MeetingRoomManager = AssemblyHelper.AssemblyCSharp.tryClass("MeetingRoomManager");
        if (!ShipStatus || !HudManager || !MeetingRoomManager) return;

        const shipStatusInstance = ShipStatus.tryField<Il2Cpp.Object>("Instance")?.value;
        if (!shipStatusInstance || shipStatusInstance.isNull()) {
            Logger.warn(`[${module.name}::callMeeting] ShipStatus.Instance is null`);
            return;
        }

        const amongUsClientInstance = module.getAmongUsClient();
        if (!amongUsClientInstance || !module.isHost(amongUsClientInstance)) {
            Logger.warn(`[${module.name}::callMeeting] Host only`);
            return;
        }

        const localPlayer = module.PlayerControl.tryField<Il2Cpp.Object>("LocalPlayer")?.value;
        if (!localPlayer || localPlayer.isNull()) {
            Logger.warn(`[${module.name}::callMeeting] LocalPlayer is null`);
            return;
        }

        MeetingRoomManager.initialize();
        const meetingRoomManagerInstance = MeetingRoomManager.tryField<Il2Cpp.Object>("Instance")?.value;
        if (!meetingRoomManagerInstance || meetingRoomManagerInstance.isNull()) {
            Logger.warn(`[${module.name}::callMeeting] MeetingRoomManager.Instance is null`);
            return;
        }

        const hasHud = HudManager.method<boolean>("get_InstanceExists").invoke();
        if (!hasHud) {
            Logger.warn(`[${module.name}::callMeeting] HudManager instance does not exist`);
            return;
        }
        const hudManagerInstance = HudManager.method<Il2Cpp.Object>("get_Instance").invoke();

        meetingRoomManagerInstance.method<void>("AssignSelf").invoke(localPlayer, NULL);
        hudManagerInstance.method<void>("OpenMeetingRoom").invoke(localPlayer);
        localPlayer.method<void>("RpcStartMeeting").invoke(NULL);
        Logger.debug(`[${module.name}::callMeeting] Called meeting as host`);
    }

    /** Host-only action: boot everyone from vents (ported from ShipModule.kickVents) */
    public kickVents(): void {
        const module = this;

        const ShipStatus = AssemblyHelper.AssemblyCSharp.tryClass("ShipStatus");
        const VentilationSystem = AssemblyHelper.AssemblyCSharp.tryClass("VentilationSystem");
        if (!ShipStatus || !VentilationSystem) return;

        const shipStatusInstance = ShipStatus.tryField<Il2Cpp.Object>("Instance")?.value;
        if (!shipStatusInstance || shipStatusInstance.isNull()) {
            Logger.warn(`[${module.name}::kickVents] ShipStatus.Instance is null`);
            return;
        }

        const client = module.getAmongUsClient();
        if (!client || !module.isHost(client)) {
            Logger.warn(`[${module.name}::kickVents] Host only`);
            return;
        }

        const allVents = shipStatusInstance.method<Il2Cpp.Array<Il2Cpp.Object>>("get_AllVents").invoke();
        for (const vent of allVents) {
            // VentilationSystem.Operation.BootImpostors = 5
            VentilationSystem.method<void>("Update", 2).invoke(5, vent.field("Id").value);
        }
    }

    private logError(context: string, error: unknown): void {
        if (this.errorsLogged.has(context)) return;
        this.errorsLogged.add(context);
        Logger.warn(`[${this.name}::${context}] ${error instanceof Error ? error.message : String(error)}`);
    }
}
