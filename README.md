# Ethereal — Host Edition

Ethereal is an Among Us Android host-only mod menu built with Frida, `frida-il2cpp-bridge`, and
`frida-java-menu`, featuring a **Material 3 Expressive** interface (expressive motion, shape
morphing, bold typography, tonal color/surface tokens).

> Based on the original Android base by AstralKitsune (MalumMenu-Android), with host features
> ported from [Hydra](https://github.com/MrDiamond64/Hydra).

## Features (host only)

**Host**
- No Kill Cooldown
- Ban Mid Game *(Hydra)*
- Block Low Levels + Minimum Level slider *(Hydra)*
- Force My Role / Role selector *(Hydra)*
- Flip Skeld (Dleks) *(Hydra)*
- Disable Game End *(Hydra)*
- Disable Meetings *(Hydra)*
- Disable Vent Cleaning *(Hydra)*
- Disable Ziplines *(Hydra)*
- Disable Spore Triggers *(Hydra)*

**Lobby**
- Force Start Game
- Skip Meeting

**Ship**
- Call Meeting (host path only)
- Kick All From Vents

All guest/client/participant-only features (movement, ESP, roles, chat, passive, debug and
unrelated Hydra non-host modules) were removed. The top app bar keeps only a language switch and
Exit (long press to close the game).

## Installation

1. Install `Ethereal.apk` from [Releases](https://github.com/getnilinstances/MalumMenu-Android/releases/latest)
   (uninstall the original Among Us first — same package name, different signature).
2. Launch Among Us and allow **Display over other apps**.
3. Tap the floating **E** icon to open the menu.

## Compiling

```sh
npm install
npm run build:dev      # dist/agent.js
npm run lint
npm run prettier
```

Build + patch + sign the APK:

```sh
objection patchapk -c objection.cfg.json -s data/AmongUs.apk -l dist/agent.js -a arm64-v8a -V 17.26.2 --pause
# python tools/patch_manifest.py <TEMP_DIR> while it pauses
mv data/AmongUs.objection.apk data/Ethereal-patched.apk
gradle signDebugApk   -PinputApk=data/Ethereal-patched.apk -PoutputApk=data/Ethereal.apk
gradle verifyApk      -Papk=data/Ethereal.apk
```

### APK signing

The root Gradle project (`build.gradle.kts`) signs the patched APK with `com.android.tools.build:apksig`:

- `signDebugApk` — debug keystore (`androiddebugkey` / `android`).
- `signReleaseApk` — release keystore from environment variables (`ETHEREAL_KEYSTORE_FILE`,
  `ETHEREAL_KEYSTORE_PASSWORD`, `ETHEREAL_KEY_ALIAS`, `ETHEREAL_KEY_PASSWORD`) or an untracked
  `keystore.properties` (copy `keystore.properties.example`).
- `verifyApk` — verifies signatures and prints signer SHA-256 fingerprints.

Secrets are gitignored and never committed.

### Google Play Games sign-in

Google Play Games verifies the calling APK's signing certificate against Innersloth's Play Console
registration (package + certificate SHA-1). This repository cannot sign with Innersloth's private key,
so a repackaged APK (debug/test/release key) cannot complete Play Games sign-in; no client-side hook can
change that because the check runs in Google Play Services, outside the game process.

What actually works:
- **Use your own release keystore** for upgrades (preserved through `signReleaseApk`/secrets), so updates
  install over previous builds without uninstalling.
- If you have a build signed with a certificate that Play Games accepts (e.g. a key registered for your
  package), supply it via the release-signing env vars/`keystore.properties`; `signReleaseApk` will use it.
- Otherwise stay on a guest/Epic/EOS account; Play Games login on re-signed APKs requires root-based
  signature spoofing or an unmodified, non-root-incompatible installation path.

## Credits

Frida, frida-il2cpp-bridge, frida-java-menu, objection, Hydra, MalumMenu PC, AstralKitsune's
MalumMenu-Android base.
