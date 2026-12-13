-- Aggregate homepage visits; one count per qualifying navigation, not unique people.
CREATE TABLE homepage_visit_daily (visit_day TEXT PRIMARY KEY NOT NULL, visits BIGINT NOT NULL DEFAULT 0 CHECK(visits>=0));
