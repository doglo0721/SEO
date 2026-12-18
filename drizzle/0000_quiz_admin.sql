CREATE TABLE administrators (id INTEGER PRIMARY KEY CHECK(id=1), username TEXT NOT NULL, password TEXT NOT NULL, must_change INTEGER NOT NULL DEFAULT 1);
--> statement-breakpoint
CREATE TABLE admin_sessions (token_hash TEXT PRIMARY KEY, expires INTEGER NOT NULL);
--> statement-breakpoint
CREATE TABLE admin_limits (bucket TEXT PRIMARY KEY, attempts INTEGER NOT NULL, expires INTEGER NOT NULL);
--> statement-breakpoint
CREATE TABLE quiz_periods (id INTEGER PRIMARY KEY, title TEXT NOT NULL, starts TEXT, ends TEXT, status TEXT NOT NULL, summary TEXT NOT NULL, created TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
--> statement-breakpoint
CREATE TABLE quiz_roads (id TEXT PRIMARY KEY, title TEXT NOT NULL, object_key TEXT NOT NULL, mime TEXT NOT NULL, position INTEGER NOT NULL, status TEXT NOT NULL, created TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
--> statement-breakpoint
CREATE TABLE quiz_questions (id TEXT PRIMARY KEY, period_id INTEGER NOT NULL REFERENCES quiz_periods(id), road_id TEXT REFERENCES quiz_roads(id), title TEXT NOT NULL, context TEXT NOT NULL, answer TEXT NOT NULL, deck TEXT NOT NULL, explanation TEXT NOT NULL, position INTEGER NOT NULL, status TEXT NOT NULL, created TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, mode TEXT NOT NULL DEFAULT 'fixed', options TEXT NOT NULL DEFAULT '["player","banker","tie"]');
--> statement-breakpoint
CREATE INDEX quiz_questions_period ON quiz_questions(period_id,position);
--> statement-breakpoint
CREATE TABLE quiz_attempts (id TEXT PRIMARY KEY, question_id TEXT NOT NULL, period_id INTEGER NOT NULL, question_title TEXT NOT NULL, result TEXT NOT NULL, stakes TEXT NOT NULL, score TEXT NOT NULL, created TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
