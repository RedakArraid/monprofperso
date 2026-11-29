import { Router } from "express";
import { S3ServiceException } from "@aws-sdk/client-s3";
import { AuthError } from "./auth";
import { getObject } from "./storage";

export const ANDROID_PACKAGE = "com.monprofperso.app";
export const ANDROID_MANIFEST = "releases/android/current.json";
export const APK_TYPE = "application/vnd.android.package-archive";

export type AndroidRelease = { version: string; versionCode: number; size: number; sha256: string };

export function androidRelease(value: unknown): AndroidRelease {
  if (!value || typeof value !== "object") throw new Error("invalid_android_release");
  const { version, versionCode, size, sha256 } = value as AndroidRelease;
  if (typeof version !== "string" || !/^\d{1,4}\.\d{1,4}(?:\.\d{1,4})?$/.test(version) ||
      !Number.isSafeInteger(versionCode) || versionCode < 1 ||
      !Number.isSafeInteger(size) || size < 1 || size > 250_000_000 ||
      typeof sha256 !== "string" || !/^[a-f\d]{64}$/.test(sha256)) throw new Error("invalid_android_release");
  return { version, versionCode, size, sha256 };
}

export function androidKey(release: AndroidRelease): string {
  return `releases/android/${release.versionCode}-${release.sha256}.apk`;
}

async function currentRelease(): Promise<AndroidRelease | null> {
  try {
    const { Body, ContentLength } = await getObject(ANDROID_MANIFEST);
    if (ContentLength === undefined || ContentLength > 4096) {
      Body.destroy();
      throw new Error("invalid_android_release");
    }
    return androidRelease(JSON.parse(await Body.transformToString()));
  } catch (error) {
    if (error instanceof S3ServiceException && error.$metadata.httpStatusCode === 404) return null;
    throw error;
  }
}

export const androidDownloads = Router();
androidDownloads.get("/downloads/android", async (_req, res) => {
  res.setHeader("Cache-Control", "no-store");
  let apk: AndroidRelease | null = null;
  try { apk = await currentRelease(); }
  catch (error) {
    if (!(error instanceof AuthError)) throw error;
  }
  const playStoreUrl = process.env.ANDROID_PLAY_PUBLISHED === "true"
    ? `https://play.google.com/store/apps/details?id=${ANDROID_PACKAGE}` : null;
  res.json({ apk, playStoreUrl });
});

androidDownloads.get("/downloads/android/apk", async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  try {
    const release = await currentRelease();
    if (!release) { res.status(404).json({ error: "android_release_unavailable" }); return; }
    const range = req.header("range");
    if (range && !/^bytes=(?:\d{1,12}-\d{0,12}|-\d{1,12})$/.test(range)) {
      res.status(416).set("Content-Range", `bytes */${release.size}`).end();
      return;
    }
    const obj = await getObject(androidKey(release), range);
    if (!range && obj.ContentLength !== release.size) {
      obj.Body.destroy();
      throw new Error("android_release_size_mismatch");
    }
    if (obj.ContentRange) res.status(206).set("Content-Range", obj.ContentRange);
    if (obj.ContentLength !== undefined) res.setHeader("Content-Length", obj.ContentLength);
    res.setHeader("Content-Type", APK_TYPE);
    res.setHeader("Content-Disposition", `attachment; filename="mon-prof-perso-${release.version}.apk"`);
    res.setHeader("Accept-Ranges", "bytes");
    obj.Body.once("error", () => res.destroy());
    res.once("close", () => obj.Body.destroy());
    obj.Body.pipe(res);
  } catch (error) {
    if (error instanceof S3ServiceException && error.$metadata.httpStatusCode === 416) {
      res.status(416).end();
      return;
    }
    res.status(503).json({ error: "android_release_unavailable" });
  }
});
