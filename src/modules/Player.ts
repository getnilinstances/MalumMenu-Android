import { AssemblyHelper } from "../core/AssemblyHelper";
import { BaseModule } from "../core/BaseModule";
import { State } from "../data/State";
import { UnityUtils } from "../utils/UnityUtils";
import { Logger } from "../logger/Logger";

/** PlayerVoteArea.VotedForId sentinel values (byte constants defined in Among Us) */
const VOTE_ID_HAS_NOT_VOTED = 255;
const VOTE_ID_MISSED_VOTE = 254;
const VOTE_ID_DEAD_VOTE = 253;
const VOTE_ID_SKIPPED_VOTE = 252;

/** Platforms enum member name -> display name (ported from MalumMenu PC Utils.PlatformTypeToString) */
const PLATFORM_DISPLAY_NAMES: Record<string, string> = {
    StandaloneEpicPC: "Epic Games",
    StandaloneSteamPC: "Steam",
    StandaloneMac: "Mac",
    StandaloneWin10: "Microsoft Store",
    StandaloneItch: "Itch.io",
    IPhone: "iPhone / iPad",
    Android: "Android",
    Switch: "Nintendo Switch",
    Xbox: "Xbox",
    Playstation: "PlayStation",
    Starlight: "Starlight"
};

/** Fallback Platforms enum values, only used if the enum member name cannot be resolved at runtime */
const PLATFORM_DISPLAY_NAMES_BY_VALUE: Record<number, string> = {
    1: "Epic Games",
    2: "Steam",
    3: "Mac",
    4: "Microsoft Store",
    5: "Itch.io",
    6: "iPhone / iPad",
    7: "Android",
    8: "Nintendo Switch",
    9: "Xbox",
    10: "PlayStation",
    112: "Starlight"
};

/** Nametag refresh interval for cached See Roles / See Player Info tags (host/level/platform may change) */
const NAMETAG_REFRESH_INTERVAL_MS = 1000;

export class PlayerModule extends BaseModule {
    public readonly name = "Player";

    private Camera!: Il2Cpp.Class;
    private Screen!: Il2Cpp.Class;
    private Vector2!: Il2Cpp.Class;

    private Constants!: Il2Cpp.Class;
    private GameData!: Il2Cpp.Class;
    private HudManager!: Il2Cpp.Class;
    private MatchInfoHudButton!: Il2Cpp.Class;
    private MeetingHud!: Il2Cpp.Class;
    private PhysicsHelpers!: Il2Cpp.Class;
    private PlayerControl!: Il2Cpp.Class;
    private PlayerPhysics!: Il2Cpp.Class;
    private PlayerPurchasesData!: Il2Cpp.Class;
    private ResolutionManager!: Il2Cpp.Class;
    private ShipStatus!: Il2Cpp.Class;
    private Vent!: Il2Cpp.Class;

    // Optional classes/methods for Reveal Votes
    private LogicOptions?: Il2Cpp.Class;
    private LogicOptionsNormal?: Il2Cpp.Class;
    private VoteSpreader?: Il2Cpp.Class;

    private LogicOptions_GetAnonymousVotes?: Il2Cpp.Method<boolean>;
    private LogicOptionsNormal_GetAnonymousVotes?: Il2Cpp.Method<boolean>;
    private MeetingHud_Update?: Il2Cpp.Method<void>;
    private MeetingHud_PopulateResults?: Il2Cpp.Method<void>;

    private revealVotesStateResults?: number;
    private readonly revealVotesVotedPlayers = new Set<number>();
    private readonly revealVotesErrorsLogged = new Set<string>();

    // Optional classes/methods for See Roles / See Player Info
    private AmongUsClient?: Il2Cpp.Class;
    private ChatBubble?: Il2Cpp.Class;
    private ColorUtility?: Il2Cpp.Class;
    private MatchInfoGuide?: Il2Cpp.Class;
    private PlayerIdentifierButton?: Il2Cpp.Class;
    private TranslationController?: Il2Cpp.Class;

    private ColorUtility_ToHtmlStringRGB?: Il2Cpp.Method<Il2Cpp.String>;
    private ChatBubble_SetName?: Il2Cpp.Method<void>;
    private MatchInfoGuide_Open?: Il2Cpp.Method<void>;
    private MatchInfoGuide_CreatePlayerEntries?: Il2Cpp.Method<void>;
    private PlayerIdentifierButton_Populate?: Il2Cpp.Method<void>;
    private TranslationController_GetString?: Il2Cpp.Method<Il2Cpp.String>;

    private emptyObjectArray?: Il2Cpp.Array<Il2Cpp.Object>;
    private playerOutfitTypeDefault?: Il2Cpp.ValueType;
    private matchInfoAnchoredPosition?: { x: number; y: number };
    private readonly enumMemberNameCache = new Map<string, Record<number, string>>();
    private readonly playerNametagCache = new Map<string, { key: string; tag: string; timestamp: number }>();
    private readonly meetingNametagCache = new Map<string, { key: string; tag: string; timestamp: number }>();
    private readonly playerInfoErrorsLogged = new Set<string>();

    private Vector2_Distance!: Il2Cpp.Method;

    private HudManager_Update!: Il2Cpp.Method;
    private MatchInfoHudButton_Update!: Il2Cpp.Method;
    private PhysicsHelpers_AnythingBetween!: Il2Cpp.Method;
    private PlayerPhysics_LateUpdate!: Il2Cpp.Method;
    private PlayerPurchasesData_GetPurchase!: Il2Cpp.Method;
    private Vent_CanUse!: Il2Cpp.Method;

    public init(): void {
        this.Camera = AssemblyHelper.CoreModule.class("UnityEngine.Camera");
        this.Screen = AssemblyHelper.CoreModule.class("UnityEngine.Screen");
        this.Vector2 = AssemblyHelper.CoreModule.class("UnityEngine.Vector2");

        this.Constants = AssemblyHelper.AssemblyCSharp.class("Constants");
        this.GameData = AssemblyHelper.AssemblyCSharp.class("GameData");
        this.HudManager = AssemblyHelper.AssemblyCSharp.class("HudManager");
        this.MatchInfoHudButton = AssemblyHelper.AssemblyCSharp.class("MatchInfoHudButton");
        this.MeetingHud = AssemblyHelper.AssemblyCSharp.class("MeetingHud");
        this.PhysicsHelpers = AssemblyHelper.AssemblyCSharp.class("PhysicsHelpers");
        this.PlayerControl = AssemblyHelper.AssemblyCSharp.class("PlayerControl");
        this.PlayerPhysics = AssemblyHelper.AssemblyCSharp.class("PlayerPhysics");
        this.PlayerPurchasesData = AssemblyHelper.AssemblyCSharp.class("PlayerPurchasesData");
        this.ResolutionManager = AssemblyHelper.AssemblyCSharp.class("ResolutionManager");
        this.ShipStatus = AssemblyHelper.AssemblyCSharp.class("ShipStatus");
        this.Vent = AssemblyHelper.AssemblyCSharp.class("Vent");

        this.Vector2_Distance = this.Vector2.method<number>("Distance", 2);

        this.HudManager_Update = this.HudManager.method<void>("Update");
        this.MatchInfoHudButton_Update = this.MatchInfoHudButton.method<void>("Update");
        this.PhysicsHelpers_AnythingBetween = this.PhysicsHelpers.method<boolean>("AnythingBetween", 5);
        this.PlayerPhysics_LateUpdate = this.PlayerPhysics.method<void>("LateUpdate");
        this.PlayerPurchasesData_GetPurchase = this.PlayerPurchasesData.method<boolean>("GetPurchase");
        this.Vent_CanUse = this.Vent.method<boolean>("CanUse", 3);

        this.initRevealVotes();
        this.initPlayerInfo();
    }

    /** Resolves classes/methods used by See Roles / See Player Info without failing the whole module if a version lacks them */
    private initPlayerInfo(): void {
        this.AmongUsClient = AssemblyHelper.AssemblyCSharp.tryClass("AmongUsClient") ?? undefined;
        this.ChatBubble = this.tryResolveClass(["ChatBubble", "AmongUs.ChatBubble", "AmongUs.Data.ChatBubble"]);
        this.MatchInfoGuide = this.tryResolveClass(["MatchInfoGuide", "AmongUs.MatchInfoGuide"]);
        this.PlayerIdentifierButton = this.tryResolveClass(["PlayerIdentifierButton", "AmongUs.PlayerIdentifierButton", "AmongUs.Data.PlayerIdentifierButton"]);

        this.ColorUtility = AssemblyHelper.CoreModule.tryClass("UnityEngine.ColorUtility") ?? undefined;
        this.ColorUtility_ToHtmlStringRGB = this.ColorUtility?.tryMethod<Il2Cpp.String>("ToHtmlStringRGB", 1) ?? undefined;

        this.TranslationController = this.tryResolveClass(["TranslationController", "AmongUs.TranslationController", "AmongUs.Data.TranslationController"]);

        this.TranslationController_GetString =
            this.TranslationController?.tryMethod<Il2Cpp.String>("GetString", 2) ??
            this.TranslationController?.tryMethod<Il2Cpp.String>("GetString", 1) ??
            undefined;

        this.ChatBubble_SetName = this.ChatBubble?.tryMethod<void>("SetName") ?? undefined;
        this.MatchInfoGuide_Open = this.MatchInfoGuide?.tryMethod<void>("Open") ?? undefined;
        this.MatchInfoGuide_CreatePlayerEntries = this.MatchInfoGuide?.tryMethod<void>("CreatePlayerEntries") ?? undefined;
        this.PlayerIdentifierButton_Populate = this.PlayerIdentifierButton?.tryMethod<void>("Populate", 1) ?? undefined;

        if (!this.TranslationController_GetString) {
            Logger.warn(`[${this.name}::initPlayerInfo] TranslationController.GetString not found; role names will fall back to enum names`);
        }

        if (!this.ChatBubble_SetName && !this.PlayerIdentifierButton_Populate) {
            Logger.warn(`[${this.name}::initPlayerInfo] Chat/Match Info nametag hooks are unavailable on this game version`);
        }
    }

    /** Resolves classes/methods used by Reveal Votes without failing the whole module if a version lacks them */
    private initRevealVotes(): void {
        this.LogicOptions = AssemblyHelper.AssemblyCSharp.tryClass("LogicOptions") ?? undefined;
        this.LogicOptionsNormal = AssemblyHelper.AssemblyCSharp.tryClass("LogicOptionsNormal") ?? undefined;
        this.VoteSpreader = AssemblyHelper.AssemblyCSharp.tryClass("VoteSpreader") ?? undefined;

        this.LogicOptions_GetAnonymousVotes = this.LogicOptions?.tryMethod<boolean>("GetAnonymousVotes") ?? undefined;
        this.LogicOptionsNormal_GetAnonymousVotes = this.LogicOptionsNormal?.tryMethod<boolean>("GetAnonymousVotes") ?? undefined;

        this.MeetingHud_Update = this.MeetingHud.tryMethod<void>("Update") ?? undefined;
        this.MeetingHud_PopulateResults = this.MeetingHud.tryMethod<void>("PopulateResults") ?? undefined;

        const meetingStates = this.MeetingHud.tryNested("MeetingStates");
        const resultsField = meetingStates?.tryField<Il2Cpp.ValueType>("Results");
        this.revealVotesStateResults = resultsField ? resultsField.value.field<number>("value__").value : undefined;

        if (!this.LogicOptions_GetAnonymousVotes && !this.LogicOptionsNormal_GetAnonymousVotes) {
            Logger.warn(`[${this.name}::initRevealVotes] GetAnonymousVotes not found; anonymous vote bypass is unavailable on this game version`);
        }

        if (!this.MeetingHud_Update || !this.MeetingHud_PopulateResults || this.revealVotesStateResults === undefined || !this.VoteSpreader) {
            Logger.warn(`[${this.name}::initRevealVotes] Some Reveal Votes methods are missing; live vote icons may not work on this game version`);
        }
    }

    public override initHooks(): void {
        const module = this;

        this.PlayerPhysics_LateUpdate.implementation = function (): void {
            // Invokes the original LateUpdate, then applies See Roles / See Player Info nametags (PC Postfix)
            const finish = (): void => {
                this.method<void>("LateUpdate").invoke();
                try {
                    module.updatePlayerNametag(this as Il2Cpp.Object);
                } catch (error) {
                    module.logPlayerInfoError("PlayerPhysics.LateUpdate", error);
                }
            };

            //const myPlayer = module.PlayerPhysics.field<Il2Cpp.Object>("myPlayer");
            const localPlayer = module.localPlayer;

            // If we leave and re-join a game, localPlayer.handle points to dead memory
            // To prevent this, we check the internal Unity m_CachedPtr for 0x0
            // Since it's always pointing to real memory
            let cachedPtr: Il2Cpp.Pointer;
            try {
                cachedPtr = UnityUtils.cachedPtr(localPlayer);
            } catch (e) {
                Logger.debug(e + " (This error is expected due to m_CachedPtr not being set yet)");
                return finish();
            }

            if (localPlayer.isNull() || cachedPtr.isNull()) {
                return finish();
            }

            // instance field: public Collider2D Collider;
            const collider = localPlayer.field<Il2Cpp.Object>("Collider").value;

            if (State.noclip) {
                collider.method("set_enabled").invoke(false);
            } else {
                collider.method("set_enabled").invoke(true);
            }

            const myPhysics = localPlayer.field<Il2Cpp.Object>("MyPhysics").value;

            if (State.customSpeed) {
                myPhysics.field<number>("Speed").value = State.speed;
                myPhysics.field<number>("GhostSpeed").value = State.speed;
            } else {
                myPhysics.field<number>("Speed").value = 2.5;
                myPhysics.field<number>("GhostSpeed").value = 3;
            }

            return finish();
        };

        // @ts-ignore
        this.PlayerPurchasesData_GetPurchase.implementation = function (itemKey: Il2Cpp.String, bundleKey: Il2Cpp.String): boolean {
            if (State.unlockCosmetics) {
                return true;
            }
            return this.method<boolean>("GetPurchase", 2).invoke(itemKey, bundleKey);
        };

        this.HudManager_Update.implementation = function (): void {
            const localPlayer = module.localPlayer;

            if (localPlayer.isNull()) {
                return this.method<void>("Update").invoke();
            }

            // NetworkedPlayerInfo
            const data = localPlayer.method<Il2Cpp.Object>("get_Data").invoke();

            let role: Il2Cpp.Object;
            let canVent: boolean;
            try {
                // RoleBehaviour
                role = data.field<Il2Cpp.Object>("Role").value;
                canVent = role.field<boolean>("CanVent").value;
            } catch (e) {
                Logger.debug(e + " (This error is expected due to Role field not being set yet)");
                return this.method<void>("Update").invoke();
            }
            const isDead = data.field<boolean>("IsDead").value;

            const MeetingHudInstance = module.MeetingHud.field<Il2Cpp.Object>("Instance").value;
            const inMeeting = !MeetingHudInstance.isNull();
            const ShipStatusInstance = module.ShipStatus.field<Il2Cpp.Object>("Instance").value;
            const inGame = !ShipStatusInstance.isNull();

            const shouldShowChatButton = State.enableChat || inMeeting || !inGame || isDead;

            const chat = this.field<Il2Cpp.Object>("Chat").value;
            const chatGameObject = UnityUtils.getGameObject(chat);

            chatGameObject.method<void>("SetActive").invoke(shouldShowChatButton);

            const shadowQuad = this.field<Il2Cpp.Object>("ShadowQuad").value;
            const shadowQuadGameObject = UnityUtils.getGameObject(shadowQuad);

            if (State.noShadows || isDead) {
                shadowQuadGameObject.method<void>("SetActive", 1).invoke(false);
            } else {
                shadowQuadGameObject.method<void>("SetActive", 1).invoke(true);
            }

            if (!canVent && !isDead) {
                const impostorVentButton = this.field<Il2Cpp.Object>("ImpostorVentButton").value;
                const impostorVentButtonGameObject = UnityUtils.getGameObject(impostorVentButton);

                impostorVentButtonGameObject.method<void>("SetActive", 1).invoke(State.unlockVents);
            }

            return this.method<void>("Update").invoke();
        };

        this.MatchInfoHudButton_Update.implementation = function (): void {
            if (State.enableChat) {
                // Prevent the MatchInfo and Chat buttons from overlapping
                const aspectPosition = this.field<Il2Cpp.Object>("aspectPosition").value;
                const distanceFromEdge = aspectPosition.field<Il2Cpp.Object>("DistanceFromEdge");

                distanceFromEdge.value = module.MatchInfoHudButton.field<Il2Cpp.Object>("adjustedDistanceFromEdge").value;
            } else {
                return this.method<void>("Update").invoke();
            }
        };

        //@ts-ignore
        this.Vent_CanUse.implementation = function (pc: Il2Cpp.Object, canUse: Il2Cpp.Reference<boolean>, couldUse: Il2Cpp.Reference<boolean>): number {
            if (!State.unlockVents) {
                return this.method<number>("CanUse", 3).invoke(pc, canUse, couldUse);
            }

            const localPlayer = module.localPlayer;
            const data = localPlayer.method<Il2Cpp.Object>("get_Data").invoke();

            if (localPlayer.isNull() || data.isNull()) {
                return this.method<number>("CanUse", 3).invoke(pc, canUse, couldUse);
            }

            const role = data.field<Il2Cpp.Object>("Role").value;
            const canVent = role.field<boolean>("CanVent").value;
            const isDead = data.field<boolean>("IsDead").value;

            if (canVent || isDead) {
                return this.method<number>("CanUse", 3).invoke(pc, canUse, couldUse);
            }

            const object = pc.method<Il2Cpp.Object>("get_Object").invoke();
            const collider = object.field<Il2Cpp.Object>("Collider").value;
            const bounds = collider.method<Il2Cpp.Object>("get_bounds").invoke();
            const center = bounds.method<Il2Cpp.Object>("get_center").invoke();

            const transform = this.method<Il2Cpp.Object>("get_transform").invoke();
            const position = transform.method<Il2Cpp.Object>("get_position").invoke();

            // Convert from Vector3 to Vector2. Works, but there's probably a better way of doing it.
            const centerX = center.field<number>("x").value;
            const centerY = center.field<number>("y").value;
            const positionX = position.field<number>("x").value;
            const positionY = position.field<number>("y").value;

            const centerVector2 = UnityUtils.createVector2(centerX, centerY);
            const positionVector2 = UnityUtils.createVector2(positionX, positionY);

            const num = module.Vector2_Distance.invoke(centerVector2, positionVector2) as number;

            const usableDistance = this.method<number>("get_UsableDistance").invoke(); // 0.75f
            const shipOnlyMask = module.Constants.field<number>("ShipOnlyMask").value;

            // Allow usage of vents unless the vent is too far or there are objects blocking the player's path
            canUse.value =
                num <= usableDistance && !module.PhysicsHelpers_AnythingBetween.invoke(collider, centerVector2, positionVector2, shipOnlyMask, false);
            couldUse.value = true;
            return num;
        };

        this.initRevealVotesHooks();
        this.initPlayerInfoHooks();
    }

    /**
     * Port of MalumMenu PC patches:
     * - LogicOptions.GetAnonymousVotes / LogicOptionsNormal.GetAnonymousVotes (Postfix: false while revealVotes is on)
     * - MeetingHud.Update (Prefix: bloop new vote icons during voting, show/hide VoteSpreader icons and SkippedVoting)
     * - MeetingHud.PopulateResults (Prefix: destroy previewed vote icons and reset tracked voters)
     */
    private initRevealVotesHooks(): void {
        const module = this;

        const installAnonymousVotesHook = (method: Il2Cpp.Method<boolean> | undefined, className: string): void => {
            if (!method) return;

            const parameterCount = method.parameterCount;

            try {
                // @ts-ignore bridge types do not allow narrowing `this` in implementation callbacks
                method.implementation = function (this: Il2Cpp.Object, ...args: Il2Cpp.Parameter.Type[]): boolean {
                    if (State.revealVotes) {
                        return false;
                    }
                    return this.method<boolean>("GetAnonymousVotes", parameterCount).invoke(...args);
                };
            } catch (error) {
                Logger.warn(`[${module.name}::initRevealVotesHooks] Failed to hook ${className}.GetAnonymousVotes: ${error}`);
            }
        };

        installAnonymousVotesHook(this.LogicOptions_GetAnonymousVotes, "LogicOptions");

        const sameAnonymousVotesMethod =
            this.LogicOptions_GetAnonymousVotes &&
            this.LogicOptionsNormal_GetAnonymousVotes &&
            this.LogicOptions_GetAnonymousVotes.virtualAddress.equals(this.LogicOptionsNormal_GetAnonymousVotes.virtualAddress);
        if (!sameAnonymousVotesMethod) {
            installAnonymousVotesHook(this.LogicOptionsNormal_GetAnonymousVotes, "LogicOptionsNormal");
        }

        if (this.MeetingHud_Update) {
            try {
                // @ts-ignore bridge types do not allow narrowing `this` in implementation callbacks
                this.MeetingHud_Update.implementation = function (this: Il2Cpp.Object): void {
                    try {
                        module.handleRevealVotesUpdate(this);
                    } catch (error) {
                        module.logRevealVotesError("MeetingHud.Update", error);
                    }

                    const result = this.method<void>("Update").invoke();

                    // PC MeetingHud_Update postfix
                    try {
                        module.updateMeetingNametags(this);
                    } catch (error) {
                        module.logPlayerInfoError("MeetingHud.Update", error);
                    }

                    return result;
                };
            } catch (error) {
                Logger.warn(`[${module.name}::initRevealVotesHooks] Failed to hook MeetingHud.Update: ${error}`);
            }
        }

        if (this.MeetingHud_PopulateResults) {
            try {
                // @ts-ignore bridge types do not allow narrowing `this` in implementation callbacks
                this.MeetingHud_PopulateResults.implementation = function (this: Il2Cpp.Object): void {
                    try {
                        module.handleRevealVotesPopulateResults(this);
                    } catch (error) {
                        module.logRevealVotesError("MeetingHud.PopulateResults", error);
                    }
                    return this.method<void>("PopulateResults").invoke();
                };
            } catch (error) {
                Logger.warn(`[${module.name}::initRevealVotesHooks] Failed to hook MeetingHud.PopulateResults: ${error}`);
            }
        }
    }

    /** MeetingHud.Update prefix logic for Reveal Votes */
    private handleRevealVotesUpdate(meetingHud: Il2Cpp.Object): void {
        const resultsState = this.revealVotesStateResults;
        if (resultsState === undefined) return;

        const state = this.getMeetingHudState(meetingHud);
        if (state === undefined || state >= resultsState) return;

        const playerStates = this.getMeetingHudPlayerStates(meetingHud);
        if (!playerStates) return;

        for (const playerVoteArea of playerStates) {
            if (!this.isUnityObjectAlive(playerVoteArea)) continue;

            const playerId = playerVoteArea.field<number>("PlayerId").value;
            const votedForId = playerVoteArea.field<number>("VotedForId").value;

            if (
                votedForId === VOTE_ID_HAS_NOT_VOTED ||
                votedForId === VOTE_ID_MISSED_VOTE ||
                votedForId === VOTE_ID_DEAD_VOTE ||
                this.revealVotesVotedPlayers.has(playerId)
            ) {
                continue;
            }

            const playerData = this.getPlayerDataById(playerId);
            if (!playerData || playerData.tryField<boolean>("Disconnected")?.value) continue;

            this.revealVotesVotedPlayers.add(playerId);

            if (votedForId !== VOTE_ID_SKIPPED_VOTE) {
                for (const votedForArea of playerStates) {
                    if (!this.isUnityObjectAlive(votedForArea)) continue;
                    if (votedForArea.field<number>("PlayerId").value !== votedForId) continue;

                    meetingHud.method<void>("BloopAVoteIcon", 3).invoke(playerData, 0, UnityUtils.getTransform(votedForArea));
                    break;
                }
            } else {
                const skippedVoting = this.getSkippedVoting(meetingHud);
                if (skippedVoting) {
                    meetingHud.method<void>("BloopAVoteIcon", 3).invoke(playerData, 0, UnityUtils.getTransform(skippedVoting));
                }
            }
        }

        const showVotes = State.revealVotes;

        for (const votedForArea of playerStates) {
            if (!this.isUnityObjectAlive(votedForArea)) continue;

            const voteSpreader = this.getVoteSpreader(votedForArea);
            if (!voteSpreader) continue;

            const votes = this.getVoteSpreaderVotes(voteSpreader);
            if (!votes) continue;

            const count = votes.method<number>("get_Count").invoke();
            for (let i = 0; i < count; i++) {
                const spriteRenderer = votes.method<Il2Cpp.Object>("get_Item", 1).invoke(i);
                if (spriteRenderer.isNull()) continue;
                UnityUtils.SetActive(UnityUtils.getGameObject(spriteRenderer), showVotes);
            }
        }

        // Required to see who skipped the voting
        const skippedVoting = this.getSkippedVoting(meetingHud);
        if (skippedVoting) {
            UnityUtils.SetActive(skippedVoting, showVotes);
        }
    }

    /** MeetingHud.PopulateResults prefix logic for Reveal Votes */
    private handleRevealVotesPopulateResults(meetingHud: Il2Cpp.Object): void {
        const playerStates = this.getMeetingHudPlayerStates(meetingHud);
        if (playerStates) {
            for (const votedForArea of playerStates) {
                if (!this.isUnityObjectAlive(votedForArea)) continue;

                const voteSpreader = this.getVoteSpreader(votedForArea);
                if (voteSpreader) this.clearVoteSpreader(voteSpreader);
            }
        }

        const skippedVoting = this.getSkippedVoting(meetingHud);
        if (skippedVoting) {
            const voteSpreader = this.getVoteSpreader(skippedVoting);
            if (voteSpreader) this.clearVoteSpreader(voteSpreader);
        }

        this.revealVotesVotedPlayers.clear();
    }

    /** Gets `MeetingHud.playerStates` (public field in known versions; property getter supported as fallback) */
    private getMeetingHudPlayerStates(meetingHud: Il2Cpp.Object): Il2Cpp.Array<Il2Cpp.Object> | undefined {
        const field = meetingHud.tryField<Il2Cpp.Array<Il2Cpp.Object>>("playerStates");
        if (field && !field.value.isNull()) return field.value;

        const getter = meetingHud.tryMethod<Il2Cpp.Array<Il2Cpp.Object>>("get_playerStates");
        if (getter) {
            const playerStates = getter.invoke();
            if (!playerStates.isNull()) return playerStates;
        }

        return undefined;
    }

    /** Gets `MeetingHud.state` (returns the enum's numeric value) */
    private getMeetingHudState(meetingHud: Il2Cpp.Object): number | undefined {
        const field = meetingHud.tryField<Il2Cpp.ValueType>("state");
        if (field) return field.value.field<number>("value__").value;

        const getter = meetingHud.tryMethod<Il2Cpp.ValueType>("get_state");
        if (getter) return getter.invoke().field<number>("value__").value;

        return undefined;
    }

    private clearVoteSpreader(voteSpreader: Il2Cpp.Object): void {
        const votes = this.getVoteSpreaderVotes(voteSpreader);
        if (!votes) return;

        const count = votes.method<number>("get_Count").invoke();
        for (let i = 0; i < count; i++) {
            const spriteRenderer = votes.method<Il2Cpp.Object>("get_Item", 1).invoke(i);
            if (spriteRenderer.isNull()) continue;
            UnityUtils.DestroyImmediate(spriteRenderer);
        }

        votes.method<void>("Clear").invoke();
    }

    /** Gets `VoteSpreader.Votes` list (field or get_Votes property depending on game version) */
    private getVoteSpreaderVotes(voteSpreader: Il2Cpp.Object): Il2Cpp.Object | undefined {
        const votesField = voteSpreader.tryField<Il2Cpp.Object>("Votes");
        if (votesField) {
            const votes = votesField.value;
            if (!votes.isNull()) return votes;
        }

        const getVotes = voteSpreader.tryMethod<Il2Cpp.Object>("get_Votes");
        if (getVotes) {
            const votes = getVotes.invoke();
            if (!votes.isNull()) return votes;
        }

        return undefined;
    }

    /** Gets the VoteSpreader component attached to the same GameObject as the given component */
    private getVoteSpreader(component: Il2Cpp.Object): Il2Cpp.Object | undefined {
        if (!this.VoteSpreader) return undefined;

        try {
            const transform = UnityUtils.getTransform(component);
            const voteSpreader = UnityUtils.getComponentFromObject(transform, this.VoteSpreader);
            if (!voteSpreader || !this.isUnityObjectAlive(voteSpreader)) return undefined;
            return voteSpreader;
        } catch (error) {
            this.logRevealVotesError("getVoteSpreader", error);
            return undefined;
        }
    }

    private getSkippedVoting(meetingHud: Il2Cpp.Object): Il2Cpp.Object | undefined {
        try {
            const skippedVoting = meetingHud.tryField<Il2Cpp.Object>("SkippedVoting")?.value;
            if (!skippedVoting || !this.isUnityObjectAlive(skippedVoting)) return undefined;
            return skippedVoting;
        } catch (error) {
            this.logRevealVotesError("getSkippedVoting", error);
            return undefined;
        }
    }

    private getPlayerDataById(playerId: number): Il2Cpp.Object | undefined {
        const gameData = this.GameData.tryField<Il2Cpp.Object>("Instance")?.value;
        if (!gameData || gameData.isNull()) return undefined;

        const playerData = gameData.tryMethod<Il2Cpp.Object>("GetPlayerById", 1)?.invoke(playerId);
        if (!playerData || playerData.isNull()) return undefined;
        return playerData;
    }

    /** Unity objects can be "destroyed" while their native pointer is still non-null, so check m_CachedPtr too */
    private isUnityObjectAlive(object: Il2Cpp.Object | undefined): object is Il2Cpp.Object {
        if (!object || object.isNull()) return false;

        try {
            return !UnityUtils.cachedPtr(object).isNull();
        } catch {
            // Not a UnityEngine.Object or m_CachedPtr is not available yet; a non-null pointer is the best we can check
            return true;
        }
    }

    private logRevealVotesError(context: string, error: unknown): void {
        if (this.revealVotesErrorsLogged.has(context)) return;
        this.revealVotesErrorsLogged.add(context);
        Logger.warn(`[${this.name}::revealVotes:${context}] ${error instanceof Error ? error.message : String(error)}`);
    }

    /**
     * Port of MalumMenu PC nametag hooks:
     * - ChatBubble.SetName postfix -> ChatNametags
     * - PlayerIdentifierButton.Populate postfix + MatchInfoGuide.Open prefix -> Match Info player list
     * (PlayerPhysics.LateUpdate and MeetingHud.Update postfixes are chained in their existing hooks)
     */
    private initPlayerInfoHooks(): void {
        const module = this;

        if (this.ChatBubble_SetName) {
            const method = this.ChatBubble_SetName;
            const parameterCount = method.parameterCount;
            try {
                // @ts-ignore bridge types do not allow narrowing `this` in implementation callbacks
                method.implementation = function (this: Il2Cpp.Object, ...args: Il2Cpp.Parameter.Type[]): void {
                    this.method<void>("SetName", parameterCount).invoke(...args);
                    if (!State.seeRoles && !State.seePlayerInfo) return;
                    try {
                        module.updateChatNametag(this);
                    } catch (error) {
                        module.logPlayerInfoError("ChatBubble.SetName", error);
                    }
                };
            } catch (error) {
                Logger.warn(`[${module.name}::initPlayerInfoHooks] Failed to hook ChatBubble.SetName: ${error}`);
            }
        }

        if (this.PlayerIdentifierButton_Populate) {
            const method = this.PlayerIdentifierButton_Populate;
            const parameterCount = method.parameterCount;
            try {
                // @ts-ignore bridge types do not allow narrowing `this` in implementation callbacks
                method.implementation = function (this: Il2Cpp.Object, ...args: Il2Cpp.Parameter.Type[]): void {
                    this.method<void>("Populate", parameterCount).invoke(...args);
                    if (!State.seeRoles && !State.seePlayerInfo) return;

                    const playerInfo = args[0];
                    if (!(playerInfo instanceof Il2Cpp.Object) || playerInfo.isNull()) return;

                    try {
                        module.updateMatchInfoNametag(this, playerInfo);
                    } catch (error) {
                        module.logPlayerInfoError("PlayerIdentifierButton.Populate", error);
                    }
                };
            } catch (error) {
                Logger.warn(`[${module.name}::initPlayerInfoHooks] Failed to hook PlayerIdentifierButton.Populate: ${error}`);
            }
        }

        if (this.MatchInfoGuide_Open && this.MatchInfoGuide_CreatePlayerEntries) {
            const method = this.MatchInfoGuide_Open;
            const parameterCount = method.parameterCount;
            try {
                // @ts-ignore bridge types do not allow narrowing `this` in implementation callbacks
                method.implementation = function (this: Il2Cpp.Object, ...args: Il2Cpp.Parameter.Type[]): void {
                    if (State.seeRoles || State.seePlayerInfo) {
                        try {
                            module.refreshMatchInfoEntries(this);
                        } catch (error) {
                            module.logPlayerInfoError("MatchInfoGuide.Open", error);
                        }
                    }
                    return this.method<void>("Open", parameterCount).invoke(...args);
                };
            } catch (error) {
                Logger.warn(`[${module.name}::initPlayerInfoHooks] Failed to hook MatchInfoGuide.Open: ${error}`);
            }
        }
    }

    /** Port of MalumESP.PlayerNametags: updates the nametag of the player owning the given PlayerPhysics */
    private updatePlayerNametag(playerPhysics: Il2Cpp.Object): void {
        const myPlayer = this.getMemberValue<Il2Cpp.Object>(playerPhysics, "myPlayer", "get_myPlayer");
        if (!myPlayer) return;

        const cosmetics = this.getMemberValue<Il2Cpp.Object>(myPlayer, "cosmetics", "get_cosmetics");
        if (!cosmetics) return;

        const seeAny = State.seeRoles || State.seePlayerInfo;
        const cacheKey = cosmetics.handle.toString();
        const cached = this.playerNametagCache.get(cacheKey);
        if (!seeAny && !cached) return;

        try {
            const data = this.getMemberValue<Il2Cpp.Object>(myPlayer, "Data", "get_Data");
            if (!data) return;

            const currentOutfit = this.getMemberValue<Il2Cpp.Object>(myPlayer, "CurrentOutfit", "get_CurrentOutfit");
            if (!currentOutfit) return;

            const playerName = this.getMemberValue<Il2Cpp.String>(currentOutfit, "PlayerName", "get_PlayerName")?.content ?? "";
            const role = this.getMemberValue<Il2Cpp.Object>(data, "Role", "get_Role");
            const key = `${+State.seeRoles}${+State.seePlayerInfo}|${data.handle}|${role?.handle ?? 0}|${playerName}`;
            const nameText = this.getMemberValue<Il2Cpp.Object>(cosmetics, "nameText", "get_nameText");
            const now = Date.now();

            if (cached && cached.key === key && now - cached.timestamp < NAMETAG_REFRESH_INTERVAL_MS && nameText) {
                const currentText = nameText.method<Il2Cpp.String>("get_text").invoke();
                if (!currentText.isNull() && currentText.content === cached.tag) return;
            }

            const tag = this.getPlayerNameTag(data, playerName);
            cosmetics.method<void>("SetName", 1).invoke(Il2Cpp.string(tag));

            if (nameText) {
                let y = 0;
                if (State.seeRoles && State.seePlayerInfo) y = 0.186;
                else if (State.seeRoles || State.seePlayerInfo) y = 0.093;

                UnityUtils.getTransform(nameText)
                    .method<void>("set_localPosition")
                    .invoke(UnityUtils.createVector3(0, y, 0));
            }

            if (seeAny) {
                this.playerNametagCache.set(cacheKey, { key, tag, timestamp: now });
            } else {
                this.playerNametagCache.delete(cacheKey);
            }
        } catch (error) {
            this.logPlayerInfoError("updatePlayerNametag", error);
        }
    }

    /** Port of MalumESP.MeetingNametags: updates nametags of all PlayerVoteArea entries during a meeting */
    private updateMeetingNametags(meetingHud: Il2Cpp.Object): void {
        const playerStates = this.getMeetingHudPlayerStates(meetingHud);
        if (!playerStates) return;

        const seeAny = State.seeRoles || State.seePlayerInfo;

        for (const playerState of playerStates) {
            if (!this.isUnityObjectAlive(playerState)) continue;

            const cacheKey = playerState.handle.toString();
            const cached = this.meetingNametagCache.get(cacheKey);
            if (!seeAny && !cached) continue;

            try {
                const playerId = playerState.field<number>("PlayerId").value;
                const data = this.getPlayerDataById(playerId);
                if (!data) continue;
                if (this.getMemberValue<boolean>(data, "Disconnected", "get_Disconnected")) continue;

                const defaultOutfit = this.getDefaultOutfit(data);
                if (!defaultOutfit) continue;

                const playerName = this.getMemberValue<Il2Cpp.String>(defaultOutfit, "PlayerName", "get_PlayerName")?.content ?? "";
                const role = this.getMemberValue<Il2Cpp.Object>(data, "Role", "get_Role");
                const key = `${+State.seeRoles}${+State.seePlayerInfo}|${data.handle}|${role?.handle ?? 0}|${playerName}`;
                const nameText = this.getMemberValue<Il2Cpp.Object>(playerState, "NameText", "get_NameText");
                if (!nameText) continue;

                const now = Date.now();
                if (cached && cached.key === key && now - cached.timestamp < NAMETAG_REFRESH_INTERVAL_MS) {
                    const currentText = nameText.method<Il2Cpp.String>("get_text").invoke();
                    if (!currentText.isNull() && currentText.content === cached.tag) continue;
                }

                const tag = this.getPlayerNameTag(data, playerName);
                nameText.method<void>("set_text", 1).invoke(Il2Cpp.string(tag));

                const transform = UnityUtils.getTransform(nameText);
                if (State.seeRoles && State.seePlayerInfo) {
                    transform.method<void>("set_localPosition").invoke(UnityUtils.createVector3(0.33, 0.08, 0));
                    UnityUtils.setLocalScale(transform, UnityUtils.createVector3(0.75, 0.75, 0.75));
                } else if (State.seeRoles || State.seePlayerInfo) {
                    transform.method<void>("set_localPosition").invoke(UnityUtils.createVector3(0.3384, 0.1125, -0.1));
                    UnityUtils.setLocalScale(transform, UnityUtils.createVector3(0.9, 1, 1));
                } else {
                    // PC default values used when resetting the nametag
                    transform.method<void>("set_localPosition").invoke(UnityUtils.createVector3(0.3384, 0.0311, -0.1));
                    UnityUtils.setLocalScale(transform, UnityUtils.createVector3(0.9, 1, 1));
                }

                if (seeAny) {
                    this.meetingNametagCache.set(cacheKey, { key, tag, timestamp: now });
                } else {
                    this.meetingNametagCache.delete(cacheKey);
                }
            } catch (error) {
                this.logPlayerInfoError("updateMeetingNametags", error);
            }
        }
    }

    /** Port of MalumESP.ChatNametags */
    private updateChatNametag(chatBubble: Il2Cpp.Object): void {
        const playerInfo = this.getMemberValue<Il2Cpp.Object>(chatBubble, "playerInfo", "get_playerInfo");
        const nameText = this.getMemberValue<Il2Cpp.Object>(chatBubble, "NameText", "get_NameText");
        if (!playerInfo || !nameText) return;

        const currentText = nameText.method<Il2Cpp.String>("get_text").invoke();
        const playerName = currentText.isNull() ? "" : (currentText.content ?? "");

        const tag = this.getPlayerNameTag(playerInfo, playerName, true);
        nameText.method<void>("set_text", 1).invoke(Il2Cpp.string(tag));

        try {
            nameText.method<void>("ForceMeshUpdate", 2).invoke(true, true);
        } catch {
            try {
                nameText.method<void>("ForceMeshUpdate").invoke();
            } catch {
                // Layout will use the previous mesh measurements
            }
        }

        const textArea = this.getMemberValue<Il2Cpp.Object>(chatBubble, "TextArea", "get_TextArea");
        const background = this.getMemberValue<Il2Cpp.Object>(chatBubble, "Background", "get_Background");
        if (!textArea || !background) return;

        const nameHeight = this.getTextHeight(nameText);
        const textHeight = this.getTextHeight(textArea);
        if (nameHeight === undefined || textHeight === undefined) return;

        const height = 0.2 + nameHeight + textHeight;
        background.method<void>("set_size", 1).invoke(UnityUtils.createVector2(5.52, height));

        const maskArea = this.getMemberValue<Il2Cpp.Object>(chatBubble, "MaskArea", "get_MaskArea");
        if (maskArea) {
            maskArea.method<void>("set_size", 1).invoke(UnityUtils.createVector2(5.52, height - 0.03));
        }
    }

    /** Port of MatchInfoGuide_CreatePlayerEntries nametag override (applied from PlayerIdentifierButton.Populate) */
    private updateMatchInfoNametag(button: Il2Cpp.Object, playerInfo: Il2Cpp.Object): void {
        const nameText = this.getMemberValue<Il2Cpp.Object>(button, "NameText", "get_NameText");
        if (!nameText) return;

        const playerName = this.getMemberValue<Il2Cpp.String>(playerInfo, "PlayerName", "get_PlayerName")?.content ?? "";
        const tag = this.getPlayerNameTag(playerInfo, playerName, false, true);
        nameText.method<void>("set_text", 1).invoke(Il2Cpp.string(tag));

        // PC moves the text up slightly (0.05) from its original anchoredPosition for readability
        try {
            const rectTransform = this.getMemberValue<Il2Cpp.Object>(nameText, "rectTransform", "get_rectTransform");
            if (!rectTransform) return;

            const getter = rectTransform.tryMethod<Il2Cpp.ValueType>("get_anchoredPosition");
            const setter = rectTransform.tryMethod<void>("set_anchoredPosition", 1);
            if (!getter || !setter) return;

            const current = getter.invoke();
            if (!this.matchInfoAnchoredPosition) {
                this.matchInfoAnchoredPosition = {
                    x: current.field<number>("x").value,
                    y: current.field<number>("y").value
                };
            }

            setter.invoke(UnityUtils.createVector2(this.matchInfoAnchoredPosition.x, this.matchInfoAnchoredPosition.y + 0.05));
        } catch (error) {
            this.logPlayerInfoError("MatchInfoGuide.position", error);
        }
    }

    /** Port of MatchInfoGuide_Open prefix: recreates player entries so Match Info nametags refresh */
    private refreshMatchInfoEntries(matchInfoGuide: Il2Cpp.Object): void {
        const normalModeSettings = matchInfoGuide.tryField<Il2Cpp.Object>("NormalModeSettings")?.value;
        const hnsModeSettings = matchInfoGuide.tryField<Il2Cpp.Object>("HnSModeSettings")?.value;

        const hasEntries = (settings: Il2Cpp.Object | undefined): boolean => {
            if (!settings || settings.isNull()) return false;
            try {
                return settings.method<number>("get_Count").invoke() > 0;
            } catch {
                return false;
            }
        };

        if (!hasEntries(normalModeSettings) && !hasEntries(hnsModeSettings)) return; // First open

        const selectable = matchInfoGuide.tryField<Il2Cpp.Object>("ControllerSelectable")?.value;
        if (!selectable || selectable.isNull()) return;

        selectable.method<void>("Clear").invoke();
        matchInfoGuide.method<void>("CreatePlayerEntries").invoke();
    }

    /**
     * Port of MalumMenu PC Utils.GetNameTag.
     * Builds the TMP rich-text nametag for the current See Roles / See Player Info state.
     */
    private getPlayerNameTag(playerInfo: Il2Cpp.Object | undefined, playerName: string, isChat = false, isMatchInfo = false): string {
        const nameTag = playerName;
        if (!playerInfo || playerInfo.isNull()) return nameTag;

        try {
            const role = this.getMemberValue<Il2Cpp.Object>(playerInfo, "Role", "get_Role");
            if (!role) return nameTag;

            if (this.getMemberValue<boolean>(playerInfo, "Disconnected", "get_Disconnected")) return nameTag;

            const playerObject = this.getMemberValue<Il2Cpp.Object>(playerInfo, "Object", "get_Object");
            if (!playerObject) return nameTag;

            const currentOutfit = this.getMemberValue<Il2Cpp.Object>(playerObject, "CurrentOutfit", "get_CurrentOutfit");
            if (!currentOutfit) return nameTag;

            const seeRoles = State.seeRoles;
            const seePlayerInfo = State.seePlayerInfo;

            if (!seeRoles && !seePlayerInfo) {
                // PC behavior when both toggles are off: color the name with its role NameColor
                // if it matches the local player's role NameColor
                if (isMatchInfo) return nameTag;

                const roleNameColor = this.getMemberValue<Il2Cpp.ValueType>(role, "NameColor", "get_NameColor");
                const localNameColor = this.getLocalPlayerNameColor();
                if (!roleNameColor || !localNameColor || !this.colorsEqual(roleNameColor, localNameColor)) return nameTag;

                return `<color=#${this.colorToHtml(roleNameColor)}>${nameTag}</color>`;
            }

            const level = (this.getMemberValue<number>(playerInfo, "PlayerLevel", "get_PlayerLevel") ?? 0) + 1;
            const amongUsClient = this.getStaticObject(this.AmongUsClient, "Instance");

            let hostString = "";
            let platform = "Unknown";
            let playerClient: Il2Cpp.Object | undefined;

            if (amongUsClient) {
                try {
                    playerClient = amongUsClient.tryMethod<Il2Cpp.Object>("GetClientFromPlayerInfo", 1)?.invoke(playerInfo);
                    const hostClient = amongUsClient.tryMethod<Il2Cpp.Object>("GetHost")?.invoke();

                    if (playerClient && hostClient && !playerClient.isNull() && !hostClient.isNull() && playerClient.handle.equals(hostClient.handle)) {
                        hostString = "Host - ";
                    }

                    if (playerClient && !playerClient.isNull() && !this.isLocalGame(amongUsClient)) {
                        platform = this.getPlatformDisplayName(playerClient);
                    }
                } catch (error) {
                    this.logPlayerInfoError("getPlayerNameTag.client", error);
                }
            }

            if (seeRoles) {
                const roleColor = this.colorToHtml(this.getMemberValue<Il2Cpp.ValueType>(role, "TeamColor", "get_TeamColor"));
                const roleName = this.getRoleName(role);

                if (seePlayerInfo) {
                    if (isChat) {
                        return `<color=#${roleColor}>${nameTag} <size=70%>${roleName}</size></color> <size=70%><color=#fb0>${hostString}Lv:${level} - ${platform}</color></size>`;
                    }
                    if (isMatchInfo) {
                        return `<size=70%><color=#fb0>${hostString}Lv:${level} - ${platform}</color></size>\r\n<color=#${roleColor}>${nameTag} <size=70%>${roleName}</size></color>`;
                    }
                    return `<size=70%><color=#fb0>${hostString}Lv:${level} - ${platform}</color></size>\r\n<color=#${roleColor}><size=70%>${roleName}</size>\r\n${nameTag}</color>`;
                }

                if (isChat || isMatchInfo) {
                    return `<color=#${roleColor}>${nameTag} <size=70%>${roleName}</size></color>`;
                }
                return `<color=#${roleColor}><size=70%>${roleName}</size>\r\n${nameTag}</color>`;
            }

            // seePlayerInfo only
            const roleNameColor = this.getMemberValue<Il2Cpp.ValueType>(role, "NameColor", "get_NameColor");
            const localNameColor = this.getLocalPlayerNameColor();
            const sameRoleColor = !!roleNameColor && !!localNameColor && this.colorsEqual(roleNameColor, localNameColor);

            if (sameRoleColor && roleNameColor) {
                const nameColor = this.colorToHtml(roleNameColor);
                if (isChat) {
                    return `<color=#${nameColor}>${nameTag}</color> <size=70%><color=#fb0>${hostString}Lv:${level} - ${platform}</color></size>`;
                }
                if (isMatchInfo) {
                    return `<size=70%><color=#fb0>${hostString}Lv:${level} - ${platform}</color></size>\r\n${nameTag}`;
                }
                return `<size=70%><color=#fb0>${hostString}Lv:${level} - ${platform}</color></size>\r\n<color=#${nameColor}>${nameTag}</color>`;
            }

            if (isChat) {
                return `${nameTag} <size=70%><color=#fb0>${hostString}Lv:${level} - ${platform}</color></size>`;
            }
            return `<size=70%><color=#fb0>${hostString}Lv:${level} - ${platform}</color></size>\r\n${nameTag}`;
        } catch (error) {
            this.logPlayerInfoError("getPlayerNameTag", error);
            return nameTag;
        }
    }

    /** Port of Utils.GetRoleName: uses the game's translated role name, falling back to the team enum name */
    private getRoleName(role: Il2Cpp.Object): string {
        try {
            const stringName = this.getMemberValue<Il2Cpp.ValueType>(role, "StringName", "get_StringName");
            if (stringName) {
                const translated = this.translateGameString(stringName);
                if (translated && translated !== "STRMISS") return translated;
            }
        } catch (error) {
            this.logPlayerInfoError("getRoleName", error);
        }

        try {
            const teamType = this.getMemberValue<Il2Cpp.ValueType>(role, "TeamType", "get_TeamType");
            if (teamType) {
                const teamName = this.getEnumMemberName(teamType.type.class, teamType.field<number>("value__").value);
                if (teamName) return teamName;
            }
        } catch (error) {
            this.logPlayerInfoError("getRoleName.team", error);
        }

        return "?";
    }

    private translateGameString(stringName: Il2Cpp.ValueType): string | undefined {
        if (!this.TranslationController_GetString) return undefined;

        const translationController = this.getStaticObject(this.TranslationController, "Instance");
        if (!translationController) return undefined;

        try {
            const method = this.TranslationController_GetString;
            const result = method.parameterCount >= 2 ? method.invoke(stringName, this.getEmptyObjectArray()) : method.invoke(stringName);

            return result.isNull() ? undefined : (result.content ?? undefined);
        } catch (error) {
            this.logPlayerInfoError("TranslationController.GetString", error);
            return undefined;
        }
    }

    private getEmptyObjectArray(): Il2Cpp.Array<Il2Cpp.Object> {
        if (!this.emptyObjectArray) {
            this.emptyObjectArray = Il2Cpp.array<Il2Cpp.Object>(Il2Cpp.corlib.class("System.Object"), []);
        }
        return this.emptyObjectArray;
    }

    private getLocalPlayerNameColor(): Il2Cpp.ValueType | undefined {
        const localPlayer = this.localPlayer;
        if (!localPlayer || localPlayer.isNull()) return undefined;

        const data = this.getMemberValue<Il2Cpp.Object>(localPlayer, "Data", "get_Data");
        if (!data) return undefined;

        const role = this.getMemberValue<Il2Cpp.Object>(data, "Role", "get_Role");
        if (!role) return undefined;

        return this.getMemberValue<Il2Cpp.ValueType>(role, "NameColor", "get_NameColor");
    }

    /** Port of Utils.isLocalGame: AmongUsClient.Instance.NetworkMode == NetworkModes.LocalGame */
    private isLocalGame(amongUsClient: Il2Cpp.Object): boolean {
        try {
            const networkMode = this.getMemberValue<Il2Cpp.ValueType>(amongUsClient, "NetworkMode", "get_NetworkMode");
            if (!networkMode) return false;
            return this.getEnumMemberName(networkMode.type.class, networkMode.field<number>("value__").value) === "LocalGame";
        } catch {
            return false;
        }
    }

    /** Port of Utils.PlatformTypeToString */
    private getPlatformDisplayName(client: Il2Cpp.Object): string {
        try {
            const platformData = this.getMemberValue<Il2Cpp.Object>(client, "PlatformData", "get_PlatformData");
            if (!platformData) return "Unknown";

            const platform = this.getMemberValue<Il2Cpp.ValueType>(platformData, "Platform", "get_Platform");
            if (!platform) return "Unknown";

            const value = platform.field<number>("value__").value;
            const memberName = this.getEnumMemberName(platform.type.class, value);

            if (memberName !== undefined) {
                if (memberName === "Starlight" || value === 112) return "Starlight";
                return PLATFORM_DISPLAY_NAMES[memberName] ?? "Unknown";
            }

            return PLATFORM_DISPLAY_NAMES_BY_VALUE[value] ?? "Unknown";
        } catch (error) {
            this.logPlayerInfoError("getPlatformDisplayName", error);
            return "Unknown";
        }
    }

    private getDefaultOutfit(data: Il2Cpp.Object): Il2Cpp.Object | undefined {
        const defaultOutfit = this.getMemberValue<Il2Cpp.Object>(data, "DefaultOutfit", "get_DefaultOutfit");
        if (defaultOutfit) return defaultOutfit;

        try {
            const outfits = this.getMemberValue<Il2Cpp.Object>(data, "Outfits", "get_Outfits");
            if (!outfits) return undefined;

            if (!this.playerOutfitTypeDefault) {
                const outfitTypeClass = this.tryResolveClass(["PlayerOutfitType", "AmongUs.PlayerOutfitType", "AmongUs.Data.PlayerOutfitType"]);
                const defaultField = outfitTypeClass?.tryField<Il2Cpp.ValueType>("Default");
                if (defaultField) this.playerOutfitTypeDefault = defaultField.value;
            }
            if (!this.playerOutfitTypeDefault) return undefined;

            return outfits.tryMethod<Il2Cpp.Object>("get_Item", 1)?.invoke(this.playerOutfitTypeDefault);
        } catch (error) {
            this.logPlayerInfoError("getDefaultOutfit", error);
            return undefined;
        }
    }

    /** Gets enum member name from its underlying numeric value (cached per enum class) */
    private getEnumMemberName(enumClass: Il2Cpp.Class, value: number): string | undefined {
        try {
            const cacheKey = enumClass.name;
            let names = this.enumMemberNameCache.get(cacheKey);

            if (!names) {
                names = {};
                for (const field of enumClass.fields) {
                    if (field.name === "value__" || !field.isStatic) continue;
                    try {
                        const memberValue = field.value as Il2Cpp.ValueType;
                        names[memberValue.field<number>("value__").value] = field.name;
                    } catch {
                        // Skip unreadable enum members
                    }
                }
                this.enumMemberNameCache.set(cacheKey, names);
            }

            return names[value];
        } catch {
            return undefined;
        }
    }

    private tryResolveClass(names: string[]): Il2Cpp.Class | undefined {
        for (const name of names) {
            const klass = AssemblyHelper.AssemblyCSharp.tryClass(name);
            if (klass) return klass;
        }
        return undefined;
    }

    private getStaticObject(klass: Il2Cpp.Class | undefined, fieldName: string): Il2Cpp.Object | undefined {
        if (!klass) return undefined;
        try {
            const value = klass.tryField<Il2Cpp.Object>(fieldName)?.value;
            if (value && !value.isNull()) return value;
        } catch {
            // ignore
        }
        return undefined;
    }

    /** Reads an instance field, falling back to its property getter if the field does not exist */
    private getMemberValue<T extends Il2Cpp.Field.Type>(object: Il2Cpp.Object | undefined, fieldName: string, getterName?: string): T | undefined {
        if (!object || object.isNull()) return undefined;

        try {
            const field = object.tryField<T>(fieldName);
            if (field) {
                const value = field.value;
                if (!this.isNullMemberValue(value)) return value;
            }
        } catch {
            // Fall back to the getter below
        }

        if (getterName) {
            try {
                const getter = object.tryMethod<T>(getterName);
                if (getter) {
                    const value = getter.invoke();
                    if (!this.isNullMemberValue(value)) return value;
                }
            } catch {
                // ignore
            }
        }

        return undefined;
    }

    private isNullMemberValue(value: unknown): boolean {
        if (value === null || value === undefined) return true;
        if (value instanceof Il2Cpp.Object || value instanceof Il2Cpp.String || value instanceof Il2Cpp.Array) {
            return value.isNull();
        }
        return false;
    }

    private getTextHeight(text: Il2Cpp.Object): number | undefined {
        try {
            const preferred = text.tryMethod<number>("get_preferredHeight");
            if (preferred) return preferred.invoke();
        } catch {
            // Try renderedHeight below
        }

        try {
            const rendered = text.tryMethod<number>("get_renderedHeight");
            if (rendered) return rendered.invoke();
        } catch {
            // ignore
        }

        return undefined;
    }

    private colorToHtml(color: Il2Cpp.ValueType | undefined): string {
        if (!color) return "FFFFFF";

        try {
            if (this.ColorUtility_ToHtmlStringRGB) {
                const result = this.ColorUtility_ToHtmlStringRGB.invoke(color);
                if (!result.isNull() && result.content) return result.content;
            }
        } catch (error) {
            this.logPlayerInfoError("colorToHtml", error);
        }

        try {
            const { r, g, b } = this.readColor(color);
            const toHex = (value: number): string =>
                Math.max(0, Math.min(255, Math.round(value * 255)))
                    .toString(16)
                    .padStart(2, "0");
            return `${toHex(r)}${toHex(g)}${toHex(b)}`.toUpperCase();
        } catch {
            return "FFFFFF";
        }
    }

    private readColor(color: Il2Cpp.ValueType): { r: number; g: number; b: number; a: number } {
        return {
            r: color.field<number>("r").value,
            g: color.field<number>("g").value,
            b: color.field<number>("b").value,
            a: color.field<number>("a").value
        };
    }

    private colorsEqual(a: Il2Cpp.ValueType, b: Il2Cpp.ValueType): boolean {
        try {
            const ca = this.readColor(a);
            const cb = this.readColor(b);
            const epsilon = 0.0001;
            return Math.abs(ca.r - cb.r) <= epsilon && Math.abs(ca.g - cb.g) <= epsilon && Math.abs(ca.b - cb.b) <= epsilon && Math.abs(ca.a - cb.a) <= epsilon;
        } catch {
            return false;
        }
    }

    private logPlayerInfoError(context: string, error: unknown): void {
        if (this.playerInfoErrorsLogged.has(context)) return;
        this.playerInfoErrorsLogged.add(context);
        Logger.warn(`[${this.name}::playerInfo:${context}] ${error instanceof Error ? error.message : String(error)}`);
    }

    public completeTask(task: Il2Cpp.Object): void {
        const module = this;
        const localPlayer = module.localPlayer;

        const taskId = task.method<number>("get_Id").invoke();
        // const isComplete = task.method<boolean>("get_IsComplete").invoke();
        localPlayer.method("RpcCompleteTask").invoke(taskId);
    }

    public completeMyTasks(): void {
        const module = this;

        const localPlayer = module.localPlayer;
        if (localPlayer.isNull()) {
            Logger.warn(`[${module.name}::completeMyTasks] LocalPlayer is null`);
            return;
        }

        // System.Collections.Generic.List<PlayerTask> myTasks;
        const myTasks = localPlayer.field<Il2Cpp.Object>("myTasks").value;

        // Iterate over the list. Source: https://github.com/vfsfitvnm/frida-il2cpp-bridge/issues/556
        const taskCount = myTasks.method<number>("get_Count").invoke();
        Logger.debug(`[${module.name}::completeMyTasks] Found ${taskCount} tasks`);
        for (let i = 0; i < taskCount; i++) {
            const task = myTasks.method<Il2Cpp.Object>("get_Item").invoke(i);
            module.completeTask(task);
        }
    }

    public changeZoom(): void {
        const module = this;

        const HudManagerInstanceExists = module.HudManager.method<boolean>("get_InstanceExists").invoke();
        if (!HudManagerInstanceExists) {
            Logger.warn(`[${module.name}::zoomOut] HudManagerInstance does not exist`);
            return;
        }

        // No isNull check here because we trust that InstanceExists tells the truth
        const HudManagerInstance = module.HudManager.method<Il2Cpp.Object>("get_Instance").invoke();

        const zoomValue = State.customZoom ? State.zoom : 3;

        const mainCamera = module.Camera.method<Il2Cpp.Object>("get_main").invoke();
        mainCamera.method<void>("set_orthographicSize").invoke(zoomValue);

        const uiCamera = HudManagerInstance.field<Il2Cpp.Object>("UICamera").value;
        uiCamera.method<void>("set_orthographicSize").invoke(zoomValue);

        module.adjustResolution();
    }

    public adjustResolution(): void {
        const module = this;

        const width = module.Screen.method<number>("get_width").invoke();
        const height = module.Screen.method<number>("get_height").invoke();
        const aspectRatio = width / height;
        const fullScreen = module.Screen.method<boolean>("get_fullScreen").invoke();

        const resolutionChanged = module.ResolutionManager.field<Il2Cpp.Object>("ResolutionChanged").value;
        resolutionChanged.method<void>("Invoke").invoke(aspectRatio, width, height, fullScreen);
    }

    /**
     * `static PlayerControl::LocalPlayer`
     *
     * @returns `PlayerControl` instance
     */
    private get localPlayer(): Il2Cpp.Object {
        return this.PlayerControl.field<Il2Cpp.Object>("LocalPlayer").value;
    }
}
