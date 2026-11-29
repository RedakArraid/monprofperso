import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { putObject, deleteFileStrict } = require("../dist/storage.js");
const { ANDROID_MANIFEST, APK_TYPE, androidKey } = require("../dist/androidDownloads.js");
const base = (process.env.API_BASE || "http://localhost:8099") + "/api/downloads/android";

test("APK public : manifest privé R2, téléchargement et reprise partielle", async () => {
  const bytes = Buffer.from("APK de test");
  const release = { version: "1.1.0", versionCode: 3, size: bytes.length,
    sha256: createHash("sha256").update(bytes).digest("hex") };
  const key = androidKey(release);
  assert.equal((await (await fetch(base)).json()).apk, null);
  assert.equal((await fetch(base + "/apk")).status, 404);
  await putObject(key, bytes, APK_TYPE);
  try {
    await putObject(ANDROID_MANIFEST, Buffer.from(JSON.stringify(release)), "application/json");
    assert.deepEqual((await (await fetch(base)).json()).apk, release);
    const response = await fetch(base + "/apk");
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("content-type"), APK_TYPE);
    assert.deepEqual(Buffer.from(await response.arrayBuffer()), bytes);
    const partial = await fetch(base + "/apk", { headers: { Range: "bytes=0-2" } });
    assert.equal(partial.status, 206);
    assert.equal(await partial.text(), "APK");
    assert.equal((await fetch(base + "/apk", { headers: { Range: "bytes=0-1,3-4" } })).status, 416);
  } finally {
    await deleteFileStrict(ANDROID_MANIFEST);
    await deleteFileStrict(key);
  }
});
