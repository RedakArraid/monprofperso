import {
  DeleteObjectCommand, GetObjectCommand, HeadObjectCommand,
  ListObjectsV2Command, PutObjectCommand, S3Client, S3ServiceException,
} from "@aws-sdk/client-s3";
import { randomUUID } from "node:crypto";
import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import type { Readable } from "node:stream";
import { IncomingMessage } from "node:http";
import type { PoolClient } from "pg";
import { pool } from "./db";
import { AuthError } from "./auth";

const endpoint = process.env.R2_ENDPOINT?.trim();
const testEndpoint = process.env.NODE_ENV === "test" && /^http:\/\/127\.0\.0\.1:[1-9]\d{0,4}$/.test(process.env.R2_TEST_ENDPOINT || "")
  ? process.env.R2_TEST_ENDPOINT : undefined;
const accessKey = process.env.R2_ACCESS_KEY_ID;
const secretKey = process.env.R2_SECRET_ACCESS_KEY;
const bucket = process.env.R2_BUCKET;
const bucketParams = { Bucket: bucket };
const requestTimeout = 15_000;

const validEndpoint = testEndpoint ?? (endpoint && /^https:\/\/[a-f0-9]{32}(?:\.(?:eu|fedramp))?\.r2\.cloudflarestorage\.com\/?$/i.test(endpoint)
  ? endpoint : undefined);
const client = validEndpoint && bucket && accessKey && secretKey ? new S3Client({
  endpoint: validEndpoint,
  region: "auto",
  credentials: { accessKeyId: accessKey, secretAccessKey: secretKey },
  forcePathStyle: true,
  requestChecksumCalculation: "WHEN_REQUIRED",
  responseChecksumValidation: "WHEN_REQUIRED",
  maxAttempts: 1,
}) : null;

function unavailable() {
  return new AuthError(503, "storage_unavailable", "Le stockage des fichiers est temporairement indisponible.");
}

export async function r2Ready(): Promise<boolean> {
  if (!client) return false;
  try {
    await client.send(new ListObjectsV2Command({ ...bucketParams, MaxKeys: 1 }), { abortSignal: AbortSignal.timeout(3000) });
    return true;
  } catch { return false; }
}

export async function putObject(key: string, buffer: Buffer, mimeType: string): Promise<void> {
  if (!client) throw unavailable();
  await client.send(new PutObjectCommand({
    ...bucketParams, Key: key, Body: buffer, ContentLength: buffer.length, ContentType: mimeType,
  }), { abortSignal: AbortSignal.timeout(requestTimeout) });
}

/** Réserve le nettoyage jusqu'à l'enregistrement de la référence en base. */
export async function putFile(
  buffer: Buffer,
  mimeType: string | null,
  fileName: string | null,
  prefix = "resources",
): Promise<string> {
  if (!client) throw unavailable();
  const ext = /\.[a-z\d]{1,12}$/i.exec(fileName ?? "")?.[0] ?? "";
  const key = `${prefix}/${randomUUID()}${ext}`;
  await pool.query("INSERT INTO storage_deletion_queue(storage_key,next_attempt_at) VALUES($1,now()+interval '1 hour')", [key]);
  try {
    await putObject(key, buffer, mimeType ?? "application/octet-stream");
    return key;
  } catch (error) {
    console.error("Échec d’envoi R2", error instanceof Error ? error.name : "UnknownError");
    throw unavailable();
  }
}

export async function finalizeUploads(db: Pick<PoolClient, "query">, keys: (string | null | undefined)[]) {
  const present = keys.filter((key): key is string => Boolean(key));
  if (!present.length) return;
  const removed = await db.query("DELETE FROM storage_deletion_queue WHERE storage_key=ANY($1::text[])", [present]);
  if (removed.rowCount !== present.length) throw new Error("upload_reservation_expired");
}

export async function getObject(key: string, range?: string) {
  if (!client) throw unavailable();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), requestTimeout);
  try {
    const result = await client.send(new GetObjectCommand({ ...bucketParams, Key: key, Range: range }), { abortSignal: controller.signal });
    const { Body } = result;
    if (!(Body instanceof IncomingMessage)) throw new Error("storage_missing_stream");
    // Un téléchargement actif peut durer plus longtemps que l’attente des en-têtes.
    Body.setTimeout(30_000, () => Body.destroy(new Error("storage_download_idle_timeout")));
    return { ...result, Body };
  } catch (error) {
    if (error instanceof S3ServiceException && [404, 416].includes(error.$metadata.httpStatusCode ?? 0)) throw error;
    throw unavailable();
  } finally {
    clearTimeout(timer);
  }
}

export async function getFileStream(key: string): Promise<Readable> {
  return (await getObject(key)).Body;
}

/** Durable privacy cleanup: failures must remain queued instead of being silently ignored. */
export async function deleteFileStrict(key: string): Promise<void> {
  if (!client) throw new Error("storage_not_configured");
  await client.send(new DeleteObjectCommand({ ...bucketParams, Key: key }), {
    abortSignal: AbortSignal.timeout(requestTimeout),
  });
}

export async function assertEmptyRestoreBucket(): Promise<void> {
  if (!client) throw new Error("storage_not_configured");
  const result = await client.send(new ListObjectsV2Command({ ...bucketParams, MaxKeys: 1 }), {
    abortSignal: AbortSignal.timeout(requestTimeout),
  });
  if (result.Contents?.length || result.IsTruncated) throw new Error("restore_bucket_must_be_empty");
}

export async function headObject(key: string) {
  if (!client) throw unavailable();
  return client.send(new HeadObjectCommand({ ...bucketParams, Key: key }), { abortSignal: AbortSignal.timeout(requestTimeout) });
}

export async function restoreExactFile(key: string, filePath: string): Promise<void> {
  if (!client) throw new Error("storage_not_configured");
  const { size } = await stat(filePath);
  const body = createReadStream(filePath);
  try {
    await client.send(new PutObjectCommand({
      ...bucketParams, Key: key, Body: body, ContentLength: size, ContentType: "application/octet-stream",
    }), { abortSignal: AbortSignal.timeout(requestTimeout) });
  } finally {
    body.destroy();
  }
}
