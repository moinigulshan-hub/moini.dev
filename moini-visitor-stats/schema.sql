CREATE TABLE IF NOT EXISTS page_visits (
  event_id TEXT PRIMARY KEY NOT NULL,
  browser_hash TEXT NOT NULL,
  country TEXT NOT NULL,
  visited_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS page_visits_time ON page_visits(visited_at);
CREATE INDEX IF NOT EXISTS page_visits_country_time ON page_visits(country, visited_at);
