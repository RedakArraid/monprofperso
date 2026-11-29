import {
  CreateBucketCommand, DeleteObjectCommand, GetObjectCommand, HeadBucketCommand,
  ListObjectsV2Command, PutObjectCommand, S3Client, S3ServiceException, type BucketLocationConstraint,
} from "@aws-sdk/client-s3";
import { randomUUID } from "node:crypto";
import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import type { Readable } from "node:stream";
import { IncomingMessage } from "node:http";
import type { PoolClient } from "pg";
import { pool } from "./db";

/**
 * Stockage objet des fichiers de ressources sur un service S3-compatible (MinIO).
 * Remplace le stockage en base (BYTEA) par un stockage durable et hors-Postgres.
 *
 * Activé dès que `S3_ENDPOINT` est défini. Sinon (ou en cas d'échec d'upload),
 * l'appelant retombe sur le stockage `BYTEA`, rétrocompatible avec l'existant.
 */
const endpoint = process.env.S3_ENDPOINT;
const port = Number(process.env.S3_PORT ?? 9000);
const useSSL = process.env.S3_USE_SSL === "true";
const accessKey = process.env.S3_ACCESS_KEY ?? "";
const secretKey = process.env.S3_SECRET_KEY ?? "";
const bucket = process.env.S3_BUCKET ?? "monprofperso";
const region = process.env.S3_REGION || (endpoint?.endsWith(".r2.cloudflarestorage.com") ? "auto" : "us-east-1");
const bucketParams = { Bucket: bucket };
const requestTimeout = 15_000;

export const storageEnabled = Boolean(endpoint);

const client = endpoint ? new S3Client({
  endpoint: `${useSSL ? "https" : "http"}://${endpoint}:${port}`,
  region,
  credentials: { accessKeyId: accessKey, secretAccessKey: secretKey },
  forcePathStyle: true,
  // Les prestataires S3 compatibles n'acceptent pas tous les sommes de contrôle optionnelles.
  requestChecksumCalculation: "WHEN_REQUIRED",
  responseChecksumValidation: "WHEN_REQUIRED",
  maxAttempts: 1,
}) : null;

async function bucketExists(client: S3Client): Promise<boolean> {
  try {
    await client.send(new HeadBucketCommand(bucketParams), { abortSignal: AbortSignal.timeout(requestTimeout) });
    return true;
  } catch (error) {
    if (error instanceof S3ServiceException && error.$metadata.httpStatusCode === 404) return false;
    throw error;
  }
}

/** Crée le bucket au démarrage s'il n'existe pas (idempotent, avec quelques essais). */
export async function ensureBucket(retries = 2): Promise<void> {
  if (!client) return;
  for (let i = 0; i < retries; i++) {
    try {
      if (!(await bucketExists(client))) {
        await client.send(new CreateBucketCommand({
          ...bucketParams,
          ...(region !== "us-east-1" && { CreateBucketConfiguration: { LocationConstraint: region as BucketLocationConstraint } }),
        }), { abortSignal: AbortSignal.timeout(requestTimeout) });
      }
      console.log(`Stockage objet prêt (bucket « ${bucket} »).`);
      return;
    } catch {
      await new Promise((r) => setTimeout(r, 1500));
    }
  }
  console.warn("Stockage objet indisponible, repli sur le stockage en base (BYTEA).");
}

/** Téléverse un fichier et renvoie sa clé d'objet, ou null si le stockage a échoué. */
export async function putFile(
  buffer: Buffer,
  mimeType: string | null,
  fileName: string | null,
  prefix = "resources",
  holdForDatabase = false,
): Promise<string | null> {
  if (!client) return null;
  const ext = fileName && fileName.includes(".") ? "." + fileName.split(".").pop() : "";
  const key = `${prefix.replace(/\/+$/, "")}/${randomUUID()}${ext}`;
  if (holdForDatabase) {
    // Le worker peut nettoyer un objet même après une interruption du processus.
    await pool.query("INSERT INTO storage_deletion_queue(storage_key,next_attempt_at) VALUES($1,now()+interval '1 hour')", [key]);
  }
  try {
    await client.send(new PutObjectCommand({
      ...bucketParams, Key: key, Body: buffer, ContentLength: buffer.length,
      ContentType: mimeType ?? "application/octet-stream",
    }), { abortSignal: AbortSignal.timeout(requestTimeout) });
    return key;
  } catch (e) {
    console.error("Échec d'upload vers le stockage objet :", e);
    return null;
  }
}

export async function finalizePrivateUploads(db: Pick<PoolClient, "query">, keys: (string | null | undefined)[]) {
  const present = keys.filter((key): key is string => Boolean(key));
  if (!present.length) return;
  const removed = await db.query("DELETE FROM storage_deletion_queue WHERE storage_key=ANY($1::text[])", [present]);
  if (removed.rowCount !== present.length) throw new Error("private_upload_reservation_expired");
}

/** Récupère un objet sous forme de flux lisible (à piper vers la réponse HTTP). */
export async function getFileStream(key: string): Promise<Readable> {
  if (!client) throw new Error("storage_disabled");
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), requestTimeout);
  try {
    const { Body } = await client.send(new GetObjectCommand({ ...bucketParams, Key: key }), { abortSignal: controller.signal });
    if (!(Body instanceof IncomingMessage)) throw new Error("storage_missing_stream");
    // Un téléchargement actif peut durer plus longtemps que l’attente des en-têtes.
    Body.setTimeout(30_000, () => Body.destroy(new Error("storage_download_idle_timeout")));
    return Body;
  } finally {
    clearTimeout(timer);
  }
}

/** Supprime un objet (best-effort, ignoré si le stockage est désactivé). */
export async function removeFile(key: string | null | undefined): Promise<void> {
  if (!storageEnabled || !key) return;
  try {
    await deleteFileStrict(key);
  } catch (e) {
    console.warn("Échec de suppression objet :", key, e);
  }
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
  if (!(await bucketExists(client))) throw new Error("restore_bucket_must_exist");
  const result = await client.send(new ListObjectsV2Command({ ...bucketParams, MaxKeys: 1 }), {
    abortSignal: AbortSignal.timeout(requestTimeout),
  });
  if (result.Contents?.length || result.IsTruncated) throw new Error("restore_bucket_must_be_empty");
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
