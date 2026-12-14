-- Private advertising creative until the approved campaign is active.
CREATE TABLE advertising_creative_media(
 request_id TEXT PRIMARY KEY REFERENCES advertising_requests(id) ON DELETE CASCADE,
 mime TEXT NOT NULL CHECK(mime IN ('image/png','image/jpeg','image/webp')),
 data BYTEA NOT NULL CHECK(length(data) BETWEEN 1 AND 2097152)
);
