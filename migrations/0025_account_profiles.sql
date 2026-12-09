CREATE TABLE account_profiles (
 account_id TEXT PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE,
 country TEXT NOT NULL DEFAULT '' CHECK(length(country)<=80),
 bio TEXT NOT NULL DEFAULT '' CHECK(length(bio)<=500),
 website TEXT NOT NULL DEFAULT '' CHECK(length(website)<=1000),
 avatar_mime TEXT CHECK(avatar_mime IN ('image/png','image/jpeg','image/webp')),
 avatar_data BLOB CHECK(avatar_data IS NULL OR length(avatar_data)<=524288),
 CHECK((avatar_mime IS NULL)=(avatar_data IS NULL))
);
