-- Existing accounts retain their IDs and ownership; NULL username means initial password setup is required.
ALTER TABLE accounts ADD COLUMN username TEXT COLLATE NOCASE CHECK(username IS NULL OR length(username) BETWEEN 3 AND 24);
CREATE UNIQUE INDEX accounts_username_unique ON accounts(username COLLATE NOCASE) WHERE username IS NOT NULL;
