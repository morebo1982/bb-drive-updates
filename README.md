# bb-drive-updates

Update infrastructure for **B&B 2D DRIVE**. This repository hosts:

- `update.json` — the signed update manifest, deployed to **GitHub Pages**
- GitHub **Releases** — the actual Windows installer and Android APK
- `.github/workflows/release.yml` — the automated manifest → release → Pages pipeline
- `artifacts/` — drop zone for locally-built release binaries

**This repository is fully self-contained.** The workflow never clones,
modifies, or pushes to any other repository. It only consumes the binaries
committed into `artifacts/` in this repo.

The game fetches `https://<owner>.github.io/bb-drive-updates/update.json`,
verifies its Ed25519 signature, downloads the platform artifact, verifies
SHA-256, then installs with explicit user confirmation.

---

## One-time manual setup

### 1. Create the repository

Create a **public** GitHub repository named `bb-drive-updates` and push this
folder's contents to it.

### 2. Signing key

A keypair was generated during setup. The **public** key is embedded in the
game at `core/update-config.js` (`manifestPublicKey`).

The **private** key (JWK JSON) must be added as a repository secret:

- Secret name: `BB_UPDATE_SIGNING_KEY_JWK`
- Value: contents of the private JWK file (kept outside this repo —
  `secrets/private-key.jwk.json` locally, **never committed**).

To regenerate a keypair:

```bash
node -e "const c=require('crypto');const {publicKey,privateKey}=c.generateKeyPairSync('ed25519');console.log(JSON.stringify(privateKey.export({format:'jwk'})))" > private-key.jwk.json
```

Then update `manifestPublicKey` in `core/update-config.js` with the new raw
public key (base64, 32 bytes) and rebuild the game.

### 3. GitHub Pages

Settings → Pages → Source: **Deploy from a branch** → branch `gh-pages` / `(root)`.
The workflow force-pushes `update.json` + `.nojekyll` to that branch on every release.

### 4. Update the manifest URL in the game

`core/update-config.js` → `manifestUrl` currently contains
`YOUR_GITHUB_USER.github.io` — replace with your real GitHub username, then
rebuild and ship the game.

---

## Cutting a release

All building happens **locally** with the existing project scripts — the
workflow only packages and publishes.

```bash
# 1. Build locally (from the game project root)
powershell -File "B_B_2D_DRIVE_Packaging/android/build-apk.ps1"     # -> android/B_B_2D_DRIVE.apk
powershell -File "B_B_2D_DRIVE_Packaging/windows/build.ps1"         # -> windows/installer/output/*_Setup.exe

# 2. Stage binaries into bb-drive-updates/artifacts/
cp "B_B_2D_DRIVE_Packaging/android/B_B_2D_DRIVE.apk" bb-drive-updates/artifacts/B_B_2D_DRIVE.apk
cp "B_B_2D_DRIVE_Packaging/windows/installer/output/"*_Setup.exe bb-drive-updates/artifacts/B_B_2D_DRIVE_Setup.exe

# 3. Commit + tag in bb-drive-updates
cd bb-drive-updates
git add artifacts/ && git commit -m "release artifacts v0.8.0"
git tag v0.8.0 && git push origin main v0.8.0
```

The workflow then: verifies both artifacts exist, non-empty, and have valid
magic bytes → computes SHA-256 + sizes → signs `update.json` → creates the
GitHub Release with both files → deploys the manifest to Pages → verifies it
over HTTPS.

**Failure safety:** if either artifact is missing or invalid, the job exits
before the manifest is generated or published — a manifest never advertises
a missing artifact.

Alternatively run **Actions → release → Run workflow** and enter the version
manually (creates tag `v<version>` automatically).

---

## Manifest schema

See `manifest.schema.json`. Key fields: `latestVersion`, `versionCode`,
`minimumSupportedVersion`, `releaseNotes`, `mandatoryUpdate`, `releaseDate`,
`channel`, `platforms.windows|android.{url,size,sha256}`, `signature`.

The signature covers the **canonical JSON** of every field except `signature`
(recursive sorted keys — see `tools/make-manifest.mjs`, mirrored in
`core/update.js`).

## versionCode convention

`major*10000 + minor*100 + patch` (e.g. `0.8.0` → `800`). The game compares
`versionCode` on Android and semver on Windows; keep them consistent.
