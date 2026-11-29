import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFile, stat } from "node:fs/promises";
import { ANDROID_MANIFEST, ANDROID_PACKAGE, APK_TYPE, androidKey, androidRelease } from "./androidDownloads";
import { getObject, putObject } from "./storage";

const sha256 = (data: Buffer) => createHash("sha256").update(data).digest("hex");

async function run() {
  const [apkPath] = process.argv.slice(2);
  if (!apkPath || !apkPath.endsWith(".apk") || process.argv.length !== 3) throw new Error("Usage: node dist/publishAndroid.js VERSION.apk");
  const signingFingerprint = process.env.ANDROID_RELEASE_SIGNING_SHA256 ?? process.env.PLAY_SIGNING_SHA256 ?? "";
  const expectedSigner = signingFingerprint.trim().replace(/:/g, "").toLowerCase();
  if (!/^[a-f\d]{64}$/.test(expectedSigner)) throw new Error("ANDROID_RELEASE_SIGNING_SHA256 doit contenir l’empreinte du certificat de distribution.");
  const signer = execFileSync(process.env.APKSIGNER_BIN || "apksigner", ["verify", "--print-certs", apkPath], { encoding: "utf8" });
  const fingerprints = signer.matchAll(/^(?:Signer #\d+|V[\d.]+ Signer(?: #\d+)?):? certificate SHA-256 digest: ([a-f\d]{64})$/gm);
  const certificates = new Set(Array.from(fingerprints, (match) => match[1]));
  if (certificates.size !== 1 || !certificates.has(expectedSigner)) throw new Error("La signature de l’APK diffère du certificat de distribution configuré.");
  const metadata = execFileSync(process.env.AAPT_BIN || "aapt", ["dump", "badging", apkPath], { encoding: "utf8" });
  const identity = /^package: name='([^']+)' versionCode='(\d+)' versionName='([^']+)'/m.exec(metadata);
  if (!identity || identity[1] !== ANDROID_PACKAGE || metadata.split("\n").includes("application-debuggable")) {
    throw new Error("Un APK Release du package Mon Prof Perso est requis.");
  }
  if ((await stat(apkPath)).size > 250_000_000) throw new Error("APK trop volumineux.");
  const bytes = await readFile(apkPath);
  const release = androidRelease({ version: identity[3], versionCode: Number(identity[2]), size: bytes.length, sha256: sha256(bytes) });
  const key = androidKey(release);
  await putObject(key, bytes, APK_TYPE);
  const uploaded = await getObject(key);
  if (sha256(Buffer.from(await uploaded.Body.transformToByteArray())) !== release.sha256) throw new Error("Somme SHA-256 différente après téléchargement R2.");
  await putObject(ANDROID_MANIFEST, Buffer.from(JSON.stringify(release)), "application/json");
  console.log(JSON.stringify(release));
}

if (require.main === module) run().catch(error => { console.error(error instanceof Error ? error.message : "Publication en échec"); process.exitCode = 1; });
