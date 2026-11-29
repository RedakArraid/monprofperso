-- Up Migration
-- L'outil migrateDocuments doit avoir copié et vérifié les anciennes pièces.
DO $$
BEGIN
  IF EXISTS (SELECT FROM resources WHERE content IS NOT NULL)
    OR EXISTS (SELECT FROM legal_documents WHERE content IS NOT NULL)
    OR EXISTS (SELECT FROM legal_document_versions WHERE content IS NOT NULL)
    OR EXISTS (SELECT FROM course_needs WHERE document_content IS NOT NULL)
    OR EXISTS (SELECT FROM teacher_applications
               WHERE id_card_content IS NOT NULL OR diploma_content IS NOT NULL OR photo_content IS NOT NULL) THEN
    RAISE EXCEPTION 'Run dist/migrateDocuments.js against this database before switching to R2';
  END IF;
END $$;

CREATE OR REPLACE FUNCTION mpp_legal_revision() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.version IS DISTINCT FROM OLD.version OR NEW.title IS DISTINCT FROM OLD.title
    OR NEW.storage_key IS DISTINCT FROM OLD.storage_key THEN
    NEW.revision_id := gen_random_uuid();
    DELETE FROM production_checks WHERE check_key='legal_review';
  END IF;
  RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION mpp_archive_legal_document_version() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.storage_key IS NOT NULL THEN
    INSERT INTO legal_document_versions
      (slug,revision_id,title,version,file_name,mime_type,size_bytes,storage_key,published_at,published_by)
    VALUES (NEW.slug,NEW.revision_id,NEW.title,NEW.version,NEW.file_name,NEW.mime_type,NEW.size_bytes,
      NEW.storage_key,NEW.updated_at,NEW.updated_by)
    ON CONFLICT(slug,revision_id) DO NOTHING;
  END IF;
  RETURN NEW;
END $$;

ALTER TABLE resources DROP COLUMN content;
ALTER TABLE legal_documents DROP COLUMN content;
ALTER TABLE legal_document_versions DROP COLUMN content;
ALTER TABLE course_needs DROP COLUMN document_content;
ALTER TABLE teacher_applications DROP COLUMN id_card_content, DROP COLUMN diploma_content, DROP COLUMN photo_content;
