#!/usr/bin/env node
/* B&B 2D DRIVE - generate + Ed25519-sign update.json.
   Canonicalization MUST match core/update.js canonical() exactly:
   recursive key sort, JSON.stringify primitives, no whitespace. */
import { createPrivateKey, sign } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';

function arg(name, dflt) {
  const i = process.argv.indexOf('--' + name);
  return i >= 0 ? process.argv[i + 1] : dflt;
}
function canonical(v) {
  if (v === null || typeof v !== 'object') return JSON.stringify(v);
  if (Array.isArray(v)) return '[' + v.map(canonical).join(',') + ']';
  return '{' + Object.keys(v).sort().map(k => JSON.stringify(k) + ':' + canonical(v[k])).join(',') + '}';
}

const version = arg('version');
const versionCode = parseInt(arg('version-code', '0'), 10);
if (!version || !versionCode) { console.error('need --version and --version-code'); process.exit(1); }

const jwkJson = process.env.BB_UPDATE_SIGNING_KEY_JWK;
if (!jwkJson) { console.error('BB_UPDATE_SIGNING_KEY_JWK secret is not set'); process.exit(1); }
const privateKey = createPrivateKey({ key: JSON.parse(jwkJson), format: 'jwk' });

const manifest = {
  schemaVersion: 1,
  latestVersion: version,
  versionCode,
  minimumSupportedVersion: arg('min-supported', '0.0.0'),
  releaseNotes: arg('notes', ''),
  mandatoryUpdate: arg('mandatory', 'false') === 'true',
  releaseDate: new Date().toISOString(),
  channel: arg('channel', 'stable'),
  platforms: {}
};
if (arg('win-url')) manifest.platforms.windows = {
  url: arg('win-url'), size: parseInt(arg('win-size', '0'), 10), sha256: arg('win-sha', '')
};
if (arg('apk-url')) manifest.platforms.android = {
  url: arg('apk-url'), size: parseInt(arg('apk-size', '0'), 10), sha256: arg('apk-sha', ''),
  packageId: 'com.bbstudio.bb2ddrive'
};
if (arg('allow-downgrade') === 'true') manifest.allowDowngrade = true;

const payload = Object.assign({}, manifest);
manifest.signature = sign(null, Buffer.from(canonical(payload), 'utf8'), privateKey).toString('base64');

const out = arg('out', 'update.json');
writeFileSync(out, JSON.stringify(manifest, null, 2) + '\n');
console.log('wrote', out, 'version', version, 'code', versionCode);
