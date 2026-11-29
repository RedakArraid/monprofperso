import { GetObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { createHash } from "node:crypto";
import { pool } from "./db";
import { getObject, headObject, putObject, r2Ready } from "./storage";

const sources = [
  ["resources", "id", "content", "storage_key", "mime_type"],
  ["legal_documents", "revision_id", "content", "storage_key", "mime_type"],
  ["legal_document_versions", "revision_id", "content", "storage_key", "mime_type"],
  ["course_needs", "id", "document_content", "document_key", "document_mime_type"],
  ["teacher_applications", "id", "id_card_content", "id_card_storage_key", "id_card_mime_type"],
  ["teacher_applications", "id", "diploma_content", "diploma_storage_key", "diploma_mime_type"],
  ["teacher_applications", "id", "photo_content", "photo_storage_key", "photo_mime_type"],
] as const;
const digest = (bytes: Buffer) => createHash("sha256").update(bytes).digest("hex");

async function run() {
  const mode = process.argv[2];
  if (!["--inventory", "--copy-to-r2"].includes(mode) || process.argv.length !== 3) {
    throw new Error("Usage: node dist/migrateDocuments.js --inventory|--copy-to-r2");
  }
  const db = await pool.connect();
  try {
    if (mode === "--inventory") {
      for (const [table, , content, key] of sources) {
        const { rows: [counts] } = await db.query(`SELECT count(${content})::int AS inline,
          count(${key})::int AS referenced FROM ${table}`);
        console.log(JSON.stringify({ table, reference: key, ...counts }));
      }
      return;
    }
    if (!(await r2Ready())) throw new Error("Le bucket R2 cible n’est pas accessible");
    const { LEGACY_S3_ENDPOINT, LEGACY_S3_BUCKET, LEGACY_S3_ACCESS_KEY, LEGACY_S3_SECRET_KEY, LEGACY_S3_REGION } = process.env;
    const source = LEGACY_S3_ENDPOINT && LEGACY_S3_BUCKET && LEGACY_S3_ACCESS_KEY && LEGACY_S3_SECRET_KEY
      ? new S3Client({ endpoint: LEGACY_S3_ENDPOINT, region: LEGACY_S3_REGION || "us-east-1", forcePathStyle: true, maxAttempts: 1,
        credentials: { accessKeyId: LEGACY_S3_ACCESS_KEY, secretAccessKey: LEGACY_S3_SECRET_KEY } }) : null;
    if ([LEGACY_S3_ENDPOINT, LEGACY_S3_BUCKET, LEGACY_S3_ACCESS_KEY, LEGACY_S3_SECRET_KEY].some(Boolean) && !source) {
      throw new Error("Configuration du stockage source incomplète");
    }
    await db.query("BEGIN");
    await db.query("SET LOCAL lock_timeout='5s'");
    await db.query("LOCK TABLE resources, legal_documents, legal_document_versions, course_needs, teacher_applications IN SHARE ROW EXCLUSIVE MODE");
    await db.query("ALTER TABLE legal_documents DISABLE TRIGGER legal_revision");
    await db.query("ALTER TABLE legal_documents DISABLE TRIGGER legal_document_history");
    const verified = new Set<string>();
    for (const [table, id, content, key, mime] of sources) {
      const ids = (await db.query(`SELECT ${id} AS id FROM ${table} WHERE ${content} IS NOT NULL OR ${key} IS NOT NULL`)).rows;
      for (const entry of ids) {
        const { rows: [row] } = await db.query(`SELECT ${content} AS bytes,${key} AS key,${mime} AS mime
          FROM ${table} WHERE ${id}=$1`, [entry.id]);
        const inline = Buffer.isBuffer(row.bytes);
        const group = table === "legal_document_versions" ? "legal_documents" : table;
        const target = row.key ?? `migrated/${group}/${key}/${entry.id}`;
        if (inline || !verified.has(target)) {
          let bytes: Buffer | undefined = inline ? row.bytes : undefined;
          if (row.key && source) {
            const original = await source.send(new GetObjectCommand({ Bucket: LEGACY_S3_BUCKET, Key: row.key }), { abortSignal: AbortSignal.timeout(30_000) });
            if (!original.Body) throw new Error("Objet source vide");
            const originalBytes = Buffer.from(await original.Body.transformToByteArray());
            if (bytes && digest(bytes) !== digest(originalBytes)) throw new Error("Copies historiques divergentes");
            bytes = originalBytes;
          }
          if (bytes) {
            if (row.key && !source) {
              const existing = await getObject(row.key);
              if (digest(Buffer.from(await existing.Body.transformToByteArray())) !== digest(bytes)) throw new Error("Copies historiques divergentes");
            } else {
              await putObject(target, bytes, row.mime ?? "application/octet-stream");
            }
            const saved = await getObject(target);
            if (digest(Buffer.from(await saved.Body.transformToByteArray())) !== digest(bytes)) throw new Error("Contrôle SHA-256 R2 en échec");
          } else {
            await headObject(target);
          }
          verified.add(target);
        }
        if (inline) await db.query(`UPDATE ${table} SET ${key}=$2,${content}=NULL WHERE ${id}=$1`, [entry.id,target]);
      }
    }
    await db.query("ALTER TABLE legal_documents ENABLE TRIGGER legal_revision");
    await db.query("ALTER TABLE legal_documents ENABLE TRIGGER legal_document_history");
    await db.query("COMMIT");
    console.log(JSON.stringify({ verifiedObjects: verified.size }));
  } catch (error) {
    await db.query("ROLLBACK");
    throw error;
  } finally { db.release(); }
}

if (require.main === module) run()
  .catch(error => { console.error(error instanceof Error ? error.message : "Migration R2 en échec"); process.exitCode = 1; })
  .finally(() => pool.end());
