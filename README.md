<p align="center">
  <b>Ethereal</b> — an Among Us Android mod menu built with Frida, frida-il2cpp-bridge and
  <a href="https://github.com/AstralKitsune/frida-java-menu">frida-java-menu</a>.
</p>

Ethereal is a rebranded and modernized continuation of the Android Among Us mod menu.
The interface is a Velocity-styled overlay (dark elevated surfaces, accent pill navigation,
card columns, search and five selectable themes) implemented with native Android views.

> **Credits:** UI design adapted from the `Velocity-Android` reference sources;
> several client-side features ported from [Hydra](https://github.com/MrDiamond64/Hydra);
> original Android base by [AstralKitsune](https://github.com/AstralKitsune/MalumMenu-Android).

# 🎉 Features

### Movement
- NoClip
- Speedhack (custom speed)
- No Ladder Cooldown *(Hydra)*
- No Zipline Cooldown *(Hydra)*

### ESP
- See Player Info (host / level / platform)
- See Roles
- No Shadows
- Reveal Votes (live vote icons + anonymous vote bypass)
- See Ghosts *(Hydra)*
- Zoom Out

### Roles
- Complete My Tasks
- Infinite Interaction Range *(Hydra)*
- No Shapeshift Animation *(Hydra)*
- Unlimited Emergency Meetings *(Hydra)*

### Ship
- Call Meeting
- Sabotage Reactor
- Open Sabotage Map
- Unlock Vents
- Kick all from Vents
- Walk in Vents

### Chat
- Enable Chat (always visible chat button)

### Host
- No Kill Cooldown
- Force Start Game
- Skip Meeting
- Disable Game End *(Hydra)*
- Disable Meetings *(Hydra)*
- Disable Vent Cleaning *(Hydra)*
- Disable Ziplines *(Hydra)*
- Disable Spore Triggers *(Hydra)*

### Passive
- Unlock Cosmetics (Hats, Visors, Skins, Pets, Nameplates, Cosmicubes, Bundles)
- Full Resolution (the game runs at half resolution by default)
- No Disconnect Penalties
- Disable Analytics
- UwUify Game
- Keyboard Mode
- Unlock FPS *(Hydra)*

### Other / Debug
- Language selection (English, German, Russian)
- Project links and changelog
- System debug information, return to main menu, exit game

# 💾 Installation

Requirements: an arm64 Android device where Among Us runs (root not required).
Emulators are not supported (`frida-java-bridge`, required by the menu, does not work on them).

1. Download `Ethereal.apk` from [Releases](https://github.com/getnilinstances/MalumMenu-Android/releases/latest).
2. Uninstall the original Among Us (the patched APK uses the same package name).
3. Install `Ethereal.apk` (allow *Install unknown apps* for the app opening it).
4. Launch Among Us and grant **Display over other apps** when asked.
5. Tap the mod icon in the top-left corner, then use the left rail / top tabs / search.

# 👷‍♂️ Compiling

Requirements:

- Node.js + Python 3.10+
- Android SDK Build Tools (for objection)
- Java 21 (for Gradle signing + apktool)
- Gradle 8.10+ (available on GitHub Actions)

## Setup

```sh
git clone https://github.com/getnilinstances/MalumMenu-Android
cd MalumMenu-Android
python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
npm install
```

Get the original game APK (single arm64 APK), e.g. extract it from your phone or merge splits
with [APKEditor](https://github.com/REAndroid/APKEditor/releases/latest), and save it as
`data/AmongUs.apk`.

## Development

```sh
npm run build:dev      # compile src/index.ts -> dist/agent.js (verbose)
npm run build:release  # minified build
npm run watch          # rebuild on change
npm run lint           # ESLint
npm run prettier       # prettier --write
```

## Build + patch + sign the APK

```sh
# 1. Patch the game APK with objection (embeds Frida Gadget + dist/agent.js)
objection patchapk -c objection.cfg.json -s data/AmongUs.apk -l dist/agent.js -a arm64-v8a -V 17.26.2 --pause
# while it waits: python tools/patch_manifest.py <TEMP_DIR>, then press Enter
mv data/AmongUs.objection.apk data/Ethereal-patched.apk

# 2. Sign with Gradle (debug or release)
gradle signDebugApk   -PinputApk=data/Ethereal-patched.apk -PoutputApk=data/Ethereal.apk
# or, with release credentials configured:
gradle signReleaseApk -PinputApk=data/Ethereal-patched.apk -PoutputApk=data/Ethereal.apk

# 3. Verify the signature
gradle verifyApk -Papk=data/Ethereal.apk

# 4. Install
adb install -i com.android.vending data/Ethereal.apk
```

### APK signing

The Gradle project at the repository root signs the patched APK with `com.android.tools.build:apksig`:

- `signDebugApk` uses `~/.android/debug.keystore` (`androiddebugkey` / `android`, auto-created with `keytool` if missing).
- `signReleaseApk` uses a release keystore provided **outside** the repository:
  - environment variables: `ETHEREAL_KEYSTORE_FILE`, `ETHEREAL_KEYSTORE_PASSWORD`, `ETHEREAL_KEY_ALIAS`, `ETHEREAL_KEY_PASSWORD`;
  - or an untracked `keystore.properties` (copy `keystore.properties.example`).
- `verifyApk` validates the APK signature and prints the signer SHA-256 fingerprint.

Keystores and `keystore.properties` are gitignored and must never be committed. Existing release keys are
preserved and reused — nothing in this repository generates or overwrites a release keystore.

For GitHub Actions / local release signing, configure the same credentials as repository secrets:
`ETHEREAL_KEYSTORE_BASE64` (base64 of the keystore file), `ETHEREAL_KEYSTORE_PASSWORD`,
`ETHEREAL_KEY_ALIAS`, `ETHEREAL_KEY_PASSWORD`. When the secrets are absent, CI falls back to debug signing so
the produced APK is always signed and installable.

## CI

`.github/workflows/build.yml` builds the script, patches the APK, signs it through Gradle
(release keystore when the secrets above exist, otherwise debug), verifies the signature, uploads the
`Ethereal.apk` / `ethereal-agent` artifacts, and publishes a GitHub Release (`v<VERSION>-<short-sha>`)
on pushes to `main` or manual dispatch.

# 🙏 Credits

- [Frida](https://frida.re/) — dynamic instrumentation toolkit
- [frida-il2cpp-bridge](https://github.com/vfsfitvnm/frida-il2cpp-bridge) — IL2CPP runtime bridge
- [frida-java-menu](https://github.com/AstralKitsune/frida-java-menu) — floating Android menu framework
- [objection](https://github.com/sensepost/objection) — Frida Gadget APK embedding
- [frida-imgui-android](https://github.com/devmaars/frida-imgui-android) — explored as an alternative native ImGui renderer (not used; the menu stays on the existing frida-java-menu architecture)
- Velocity-Android — UI design reference (layouts, components, navigation, animations, styling)
- [Hydra](https://github.com/MrDiamond64/Hydra) — feature reference
- [MalumMenu](https://github.com/scp222thj/MalumMenu) — original PC cheat menu
- [AstralKitsune/MalumMenu-Android](https://github.com/AstralKitsune/MalumMenu-Android) — original Android base

# ⚠️ Disclaimer

This project is not affiliated with Among Us or Innersloth LLC. Use it only in an authorized test
environment and in accordance with the game's terms of service and Innersloth's Code of Conduct.
