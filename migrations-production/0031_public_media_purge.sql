-- Persistent public media invalidation outbox. No image bytes or personal data.
CREATE TABLE IF NOT EXISTS public_media_purge_queue (
 id TEXT PRIMARY KEY,
 cache_tag TEXT NOT NULL,
 created_at TEXT NOT NULL,
 next_attempt_at TEXT NOT NULL,
 attempts INTEGER NOT NULL DEFAULT 0 CHECK (attempts >= 0)
);
CREATE INDEX IF NOT EXISTS public_media_purge_due_idx ON public_media_purge_queue(next_attempt_at);
