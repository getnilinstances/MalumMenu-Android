import { AssemblyHelper } from "../core/AssemblyHelper";
import { BaseModule } from "../core/BaseModule";
import { State } from "../data/State";
import { Logger } from "../logger/Logger";
import { toast } from "frida-java-menu";

type NetObjType = "PlayerControl" | "PlayerPhysics" | "CustomNetworkTransform" | "ShipStatus";

interface SupportedCheck {
    name: string;
    netObject: NetObjType;
    enabled: () => boolean;
    validate: (player: Il2Cpp.Object | undefined, reader: Il2Cpp.Object) => boolean;
}

/**
 * Ethereal Anticheat — supported subset of Hydra-main's anticheat, ported 1:1 in behaviour:
 *  - core dispatcher on HandleRpc (expected net object check, read position save/restore, discard toggle)
 *  - Flag(player, reason, shouldPunish) with notification + host punishment (None/Kick/ErrorKick/Ban)
 *  - Supported RPC checks (payload-free or simple reader reads only):
 *      EnterVent, ExitVent, SnapTo, ReportDeadBody, Exiled, PlayAnimation, CheckName, SetLevel
 */
export class AnticheatModule extends BaseModule {
    public readonly name = "Anticheat";

    private rpcIds: Record<string, number> = {};
    private methods: Partial<Record<string, Il2Cpp.Method<void>>> = {};
    private checks: SupportedCheck[] = [];
    private errorsLogged = new Set<string>();

    private AmongUsClient?: Il2Cpp.Class;
    private LobbyBehaviour?: Il2Cpp.Class;
    private ShipStatus?: Il2Cpp.Class;
    private RoleManager?: Il2Cpp.Class;
    private GameManager?: Il2Cpp.Class;
    private DisconnectReasons?: Il2Cpp.Class;

    public init(): void {
        this.AmongUsClient = this.tryResolve(["AmongUsClient"]);
        this.LobbyBehaviour = this.tryResolve(["LobbyBehaviour"]);
        this.ShipStatus = this.tryResolve(["ShipStatus"]);
        this.RoleManager = this.tryResolve(["RoleManager", "AmongUs.GameOptions.RoleManager"]);
        this.GameManager = this.tryResolve(["GameManager"]);
        this.DisconnectReasons = this.tryResolve(["DisconnectReasons", "Hazel.DisconnectReasons"]);

        const rpcEnum = this.tryResolve(["Hazel.RpcCalls", "RpcCalls"]);
        for (const name of ["PlayAnimation", "Exiled", "CheckName", "ReportDeadBody", "EnterVent", "ExitVent", "SnapTo", "SetLevel"]) {
            try {
                const field = rpcEnum?.tryField<Il2Cpp.ValueType>(name);
                if (field) this.rpcIds[name] = field.value.field<number>("value__").value;
            } catch {
                // Unreadable enum member
            }
        }

        const playerControl = this.tryResolve(["PlayerControl"]);
        const playerPhysics = this.tryResolve(["PlayerPhysics"]);
        const netTransform = this.tryResolve(["CustomNetworkTransform"]);
        const shipStatus = this.ShipStatus;
        this.methods.PlayerControl = playerControl?.tryMethod<void>("HandleRpc", 2) ?? undefined;
        this.methods.PlayerPhysics = playerPhysics?.tryMethod<void>("HandleRpc", 2) ?? undefined;
        this.methods.CustomNetworkTransform = netTransform?.tryMethod<void>("HandleRpc", 2) ?? undefined;
        this.methods.ShipStatus = shipStatus?.tryMethod<void>("HandleRpc", 2) ?? undefined;

        this.checks = [
            this.check(
                "EnterVent",
                "PlayerPhysics",
                () => State.acEnterVent,
                p => this.validateVent(p, "enter")
            ),
            this.check(
                "ExitVent",
                "PlayerPhysics",
                () => State.acExitVent,
                p => this.validateVent(p, "exit")
            ),
            this.check(
                "SnapTo",
                "CustomNetworkTransform",
                () => State.acSnapTo,
                p => this.validateSnapTo(p)
            ),
            this.check(
                "ReportDeadBody",
                "PlayerControl",
                () => State.acReportDeadBody,
                p => this.validateReportDeadBody(p)
            ),
            this.check(
                "Exiled",
                "PlayerControl",
                () => State.acExiled,
                p => this.validateExiled(p)
            ),
            this.check(
                "PlayAnimation",
                "PlayerControl",
                () => State.acPlayAnimation,
                (p, r) => this.validatePlayAnimation(p, r)
            ),
            this.check(
                "CheckName",
                "PlayerControl",
                () => State.acCheckName,
                (p, r) => this.validateCheckName(p, r)
            ),
            this.check(
                "SetLevel",
                "PlayerControl",
                () => State.acSetLevel,
                (p, r) => this.validateSetLevel(p, r)
            )
        ];

        Logger.debug(
            `[${this.name}::init] Supported RPC checks resolved: ${this.checks
                .filter(c => this.rpcIds[c.name] !== undefined)
                .map(c => c.name)
                .join(", ")}`
        );
    }

    private tryResolve(names: string[]): Il2Cpp.Class | undefined {
        for (const name of names) {
            const klass = AssemblyHelper.AssemblyCSharp.tryClass(name);
            if (klass) return klass;
        }
        return undefined;
    }

    private check(name: string, netObject: NetObjType, enabled: () => boolean, validate: SupportedCheck["validate"]): SupportedCheck {
        return { name, netObject, enabled, validate };
    }

    public override initHooks(): void {
        const module = this;
        const install = (type: NetObjType, rpcName: string): void => {
            const method = this.methods[type];
            if (!method) return;
            const parameterCount = method.parameterCount;
            try {
                // @ts-ignore bridge types do not allow narrowing `this` in implementation callbacks
                method.implementation = function (this: Il2Cpp.Object, callId: number, reader: Il2Cpp.Object): void {
                    let allowed = true;
                    try {
                        allowed = module.handleRpc(type, this, callId, reader);
                    } catch (error) {
                        module.logError(`HandleRpc:${type}:${rpcName}`, error);
                    }
                    if (!allowed) return;
                    return this.method<void>("HandleRpc", parameterCount).invoke(callId, reader);
                };
            } catch (error) {
                Logger.warn(`[${module.name}::initHooks] Failed to hook ${type}.HandleRpc: ${error}`);
            }
        };

        install("PlayerControl", "PlayerControl");
        install("PlayerPhysics", "PlayerPhysics");
        install("CustomNetworkTransform", "CustomNetworkTransform");
        install("ShipStatus", "ShipStatus");
    }

    private handleRpc(sourceNetObject: NetObjType, instance: Il2Cpp.Object, callId: number, reader: Il2Cpp.Object): boolean {
        if (!State.anticheatEnabled) return true;

        const entry = this.checks.find(c => this.rpcIds[c.name] === callId);
        if (!entry || !entry.enabled()) return true;

        if (sourceNetObject !== entry.netObject) {
            return false;
        }

        let player: Il2Cpp.Object | undefined;
        if (sourceNetObject === "PlayerControl" || sourceNetObject === "PlayerPhysics" || sourceNetObject === "CustomNetworkTransform") {
            player = this.playerFromNetObject(sourceNetObject, instance);
        }

        const oldPosition = this.readPosition(reader);
        let isValid = true;
        try {
            isValid = entry.validate(player, reader);
        } catch (error) {
            this.logError(`check:${entry.name}`, error);
        }
        this.setReaderPosition(reader, oldPosition);

        return isValid || !State.anticheatDiscard;
    }

    // ------------------------------------------------------------------
    // Helpers
    // ------------------------------------------------------------------

    private playerFromNetObject(type: NetObjType, instance: Il2Cpp.Object): Il2Cpp.Object | undefined {
        try {
            if (type === "PlayerControl") return instance;
            const player = instance.tryField<Il2Cpp.Object>("myPlayer")?.value;
            if (player && !player.isNull()) return player;
        } catch {
            // ignore
        }
        return undefined;
    }

    private readPosition(reader: Il2Cpp.Object): number | undefined {
        try {
            const field = reader.tryField<number>("Position");
            if (field) return field.value;
            const getter = reader.tryMethod<number>("get_Position", 0);
            if (getter) return getter.invoke();
        } catch {
            // ignore
        }
        return undefined;
    }

    private setReaderPosition(reader: Il2Cpp.Object, position: number | undefined): void {
        if (position === undefined) return;
        try {
            const field = reader.tryField<number>("Position");
            if (field) {
                field.value = position;
                return;
            }
            reader.tryMethod<void>("set_Position", 1)?.invoke(position);
        } catch {
            // ignore
        }
    }

    private readByte(reader: Il2Cpp.Object): number {
        return reader.method<number>("ReadByte", 0).invoke();
    }

    private readPackedUInt32(reader: Il2Cpp.Object): number {
        return reader.method<number>("ReadPackedUInt32", 0).invoke();
    }

    private readString(reader: Il2Cpp.Object): string {
        const value = reader.method<Il2Cpp.String>("ReadString", 0).invoke();
        return value && !value.isNull() ? (value.content ?? "") : "";
    }

    private getPlayerData(player: Il2Cpp.Object | undefined): Il2Cpp.Object | undefined {
        if (!player || player.isNull()) return undefined;
        try {
            const data = player.tryField<Il2Cpp.Object>("Data")?.value;
            if (data && !data.isNull()) return data;
            return player.tryMethod<Il2Cpp.Object>("get_Data", 0)?.invoke();
        } catch {
            return undefined;
        }
    }

    private playerName(player: Il2Cpp.Object | undefined): string {
        const data = this.getPlayerData(player);
        try {
            const name = data?.tryField<Il2Cpp.String>("PlayerName")?.value;
            return name && !name.isNull() ? (name.content ?? "Unknown") : "Unknown";
        } catch {
            return "Unknown";
        }
    }

    private isDead(player: Il2Cpp.Object | undefined): boolean {
        const data = this.getPlayerData(player);
        try {
            return data?.tryField<boolean>("IsDead")?.value ?? false;
        } catch {
            return false;
        }
    }

    private roleCanVent(player: Il2Cpp.Object | undefined): boolean {
        const data = this.getPlayerData(player);
        try {
            const role = data?.tryField<Il2Cpp.Object>("Role")?.value;
            return role?.tryField<boolean>("CanVent")?.value ?? false;
        } catch {
            return false;
        }
    }

    private isImpostorRole(player: Il2Cpp.Object | undefined): boolean {
        try {
            const data = this.getPlayerData(player);
            if (!data || !this.RoleManager) return false;
            const roleTypeField = data.tryField<Il2Cpp.ValueType>("RoleType");
            if (!roleTypeField) return false;
            const result = this.RoleManager.tryMethod<boolean>("IsImpostorRole", 1)?.invoke(roleTypeField.value);
            return !!result;
        } catch {
            return false;
        }
    }

    private isHideAndSeek(): boolean {
        try {
            const gm = this.GameManager?.tryField<Il2Cpp.Object>("Instance")?.value;
            if (!gm || gm.isNull()) return false;
            return !!gm.tryMethod<boolean>("IsHideAndSeek", 0)?.invoke();
        } catch {
            return false;
        }
    }

    private visualTasksEnabled(): boolean {
        try {
            const gm = this.GameManager?.tryField<Il2Cpp.Object>("Instance")?.value;
            if (!gm || gm.isNull()) return true;
            const options = gm.tryField<Il2Cpp.Object>("LogicOptions")?.value;
            if (!options) return true;
            return !!options.tryMethod<boolean>("GetVisualTasks", 0)?.invoke();
        } catch {
            return true;
        }
    }

    private shipStatusExists(): boolean {
        try {
            const ship = this.ShipStatus?.tryField<Il2Cpp.Object>("Instance")?.value;
            return !!ship && !ship.isNull();
        } catch {
            return false;
        }
    }

    private inLobby(): boolean {
        try {
            const lobby = this.LobbyBehaviour?.tryField<Il2Cpp.Object>("Instance")?.value;
            return !!lobby && !lobby.isNull();
        } catch {
            return false;
        }
    }

    private getAmongUsClient(): Il2Cpp.Object | undefined {
        const client = this.AmongUsClient?.tryField<Il2Cpp.Object>("Instance")?.value;
        return client && !client.isNull() ? client : undefined;
    }

    // ------------------------------------------------------------------
    // Checks (ported from Hydra anticheat/rpc/*.cs)
    // ------------------------------------------------------------------

    private validateVent(player: Il2Cpp.Object | undefined, mode: "enter" | "exit"): boolean {
        if (!this.shipStatusExists()) {
            this.flag(player, `${this.playerName(player)} tried to ${mode} a vent when there is no instance of ShipStatus.`);
            return false;
        }
        if (!this.isDead(player) && !this.roleCanVent(player)) {
            this.flag(player, `${this.playerName(player)} tried to ${mode} a vent when their role does not support venting.`);
            return false;
        }
        if (this.isHideAndSeek() && this.isImpostorRole(player)) {
            this.flag(player, `${this.playerName(player)} tried to ${mode} a vent while being the seeker.`);
            return false;
        }
        return true;
    }

    private validateSnapTo(player: Il2Cpp.Object | undefined): boolean {
        if (this.inLobby()) {
            this.flag(player, `${this.playerName(player)} sent the SnapTo RPC while inside the lobby.`);
            return false;
        }
        return true;
    }

    private validateReportDeadBody(player: Il2Cpp.Object | undefined): boolean {
        if (this.isHideAndSeek()) {
            this.flag(player, `${this.playerName(player)} attempted to call a meeting in Hide and Seek`);
            return false;
        }
        return true;
    }

    private validateExiled(player: Il2Cpp.Object | undefined): boolean {
        this.flag(player, `${this.playerName(player)} sent an invalid Exiled RPC.`);
        return false;
    }

    private validatePlayAnimation(player: Il2Cpp.Object | undefined, reader: Il2Cpp.Object): boolean {
        const animation = this.readByte(reader);
        if (this.inLobby()) {
            this.flag(player, `${this.playerName(player)} sent the PlayAnimation RPC for task ${animation} inside the lobby.`);
            return false;
        }
        if (this.isImpostorRole(player)) {
            this.flag(player, `${this.playerName(player)} sent the PlayAnimation RPC for task ${animation} when they are an imposter.`);
            return false;
        }
        if (!this.visualTasksEnabled()) {
            this.flag(player, `${this.playerName(player)} sent the PlayAnimation RPC for task ${animation} when visual tasks are off.`);
            return false;
        }
        return true;
    }

    private validateCheckName(player: Il2Cpp.Object | undefined, reader: Il2Cpp.Object): boolean {
        const requestedName = this.readString(reader);
        if (requestedName.length > 10) {
            this.flag(player, `${requestedName} tried setting their name to something too long (${requestedName.length}).`);
            return false;
        }
        if (requestedName.includes("<")) {
            this.flag(player, `${requestedName} requested a name with invalid characters.`);
            return false;
        }
        return true;
    }

    private validateSetLevel(player: Il2Cpp.Object | undefined, reader: Il2Cpp.Object): boolean {
        const MAX_PLAYER_LEVEL = 10000;
        const level = this.readPackedUInt32(reader);
        if (level > MAX_PLAYER_LEVEL) {
            this.flag(player, `${this.playerName(player)} sent SetLevel RPC with a level that is too high (${level}).`);
            try {
                player?.tryMethod<void>("SetLevel", 1)?.invoke(MAX_PLAYER_LEVEL);
            } catch {
                // ignore
            }
            return false;
        }
        if (this.shipStatusExists()) {
            this.flag(player, `${this.playerName(player)} sent SetLevel RPC when the game has already started.`);
            return false;
        }
        return true;
    }

    // ------------------------------------------------------------------
    // Flag / Punish (ported from Hydra Anticheat.Flag/Punish)
    // ------------------------------------------------------------------

    private flag(player: Il2Cpp.Object | undefined, reason: string, shouldPunish = true): void {
        try {
            const localPlayer = AssemblyHelper.AssemblyCSharp.tryClass("PlayerControl")?.tryField<Il2Cpp.Object>("LocalPlayer")?.value;
            if (player && localPlayer && !localPlayer.isNull() && player.handle.equals(localPlayer.handle)) return;
        } catch {
            // continue
        }

        Logger.warn(`[Anticheat] ${reason}`);

        if (State.anticheatNotify) {
            try {
                toast(reason, 1);
            } catch {
                // toast unavailable
            }
        }

        const client = this.getAmongUsClient();
        if (client && shouldPunish) {
            try {
                if (client.method<boolean>("get_AmHost", 0).invoke()) this.punish(player);
            } catch (error) {
                this.logError("flag", error);
            }
        }
    }

    private punish(player: Il2Cpp.Object | undefined): void {
        if (!player || player.isNull() || State.anticheatPunishment === "None") return;

        const client = this.getAmongUsClient();
        if (!client) return;
        const ownerId = player.tryField<number>("OwnerId")?.value;
        if (ownerId === undefined) return;
        const name = this.playerName(player);

        switch (State.anticheatPunishment) {
            case "Kick":
                Logger.warn(`[Anticheat] ${name} was kicked by Ethereal Anticheat`);
                client.method<void>("KickPlayer", 2).invoke(ownerId, false);
                break;
            case "ErrorKick": {
                Logger.warn(`[Anticheat] ${name} was error-kicked by Ethereal Anticheat`);
                const gameState = client.tryField<Il2Cpp.ValueType>("GameState")?.value;
                const startedValue = this.gameStateStartedValue();
                const started = gameState && startedValue !== undefined && gameState.field<number>("value__").value === startedValue;
                const enumClass = this.DisconnectReasons;
                const timeoutType = enumClass?.tryField<Il2Cpp.ValueType>("ClientTimeout")?.value;
                if (started && timeoutType) {
                    client.method<void>("SendLateRejection", 2).invoke(ownerId, timeoutType);
                } else {
                    client.method<void>("KickPlayer", 2).invoke(ownerId, false);
                }
                break;
            }
            case "Ban":
                Logger.warn(`[Anticheat] ${name} was banned by Ethereal Anticheat`);
                client.method<void>("KickPlayer", 2).invoke(ownerId, true);
                break;
        }
    }

    private gameStateStartedValue(): number | undefined {
        try {
            const gameStates = this.tryResolve(["InnerNet.InnerNetClient"])?.tryNested("GameStates");
            const field = gameStates?.tryField<Il2Cpp.ValueType>("Started");
            return field?.value.field<number>("value__").value;
        } catch {
            return undefined;
        }
    }

    private logError(context: string, error: unknown): void {
        if (this.errorsLogged.has(context)) return;
        this.errorsLogged.add(context);
        Logger.warn(`[${this.name}::${context}] ${error instanceof Error ? error.message : String(error)}`);
    }
}
