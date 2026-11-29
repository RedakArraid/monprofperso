import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { Client, Pool } from "pg";

const require = createRequire(import.meta.url);
const { runner } = await import("node-pg-migrate");
const { applyMigrations } = require("../dist/migrations.js");
const { deleteFileStrict, getObject } = require("../dist/storage.js");
const dir = fileURLToPath(new URL("../migrations", import.meta.url));

test("R2 : copie contrôlée du BYTEA, révision légale préservée et reprise après refus de migrer", async () => {
  const database = `mpp_r2_${process.pid}_${Date.now()}`;
  const control = new Client();
  await control.connect();
  await control.query(`CREATE DATABASE "${database}"`);
  const pool = new Pool({ database, max: 1 });
  let key;
  try {
    const client = await pool.connect();
    try {
      await runner({ dbClient: client, dir, direction: "up", count: 40, migrationsTable: "pgmigrations", singleTransaction: false, log() {} });
    } finally { client.release(); }
    const pdf = Buffer.from("%PDF-1.4\nDocument historique de test\n%%EOF");
    const { rows: [original] } = await pool.query(
      "UPDATE legal_documents SET content=$1,mime_type='application/pdf' WHERE slug='cgu' RETURNING revision_id", [pdf],
    );
    await assert.rejects(applyMigrations(pool), /Run dist\/migrateDocuments\.js/);
    execFileSync(process.execPath, [fileURLToPath(new URL("../dist/migrateDocuments.js", import.meta.url)), "--copy-to-r2"], {
      env: { ...process.env, PGDATABASE: database },
    });
    await applyMigrations(pool);
    const { rows: [migrated] } = await pool.query(`SELECT d.revision_id,d.storage_key,v.storage_key AS archive
      FROM legal_documents d JOIN legal_document_versions v USING(slug,revision_id) WHERE d.slug='cgu'`);
    key = migrated.storage_key;
    assert.equal(migrated.revision_id, original.revision_id);
    assert.equal(migrated.archive, key);
    assert.deepEqual(Buffer.from(await (await getObject(key)).Body.transformToByteArray()), pdf);
    const legacy = await pool.query("SELECT FROM information_schema.columns WHERE table_name='legal_documents' AND column_name='content'");
    assert.equal(legacy.rowCount, 0);
  } finally {
    try { if (key) await deleteFileStrict(key); }
    finally {
      await pool.end();
      await control.query(`DROP DATABASE "${database}"`);
      await control.end();
    }
  }
});
