-- Values entered by Evo Meals. Kept apart from the estimates, which are
-- rewritten at every start, and from the verified import.
CREATE TABLE menu_nutrition_edits (
 menu_item_id INTEGER NOT NULL REFERENCES menu_items(id),
 audience TEXT NOT NULL CHECK(audience IN ('Junior','Senior')),
 serving_g REAL NOT NULL CHECK(serving_g > 0),
 calories REAL NOT NULL CHECK(calories >= 0),
 protein REAL NOT NULL CHECK(protein >= 0),
 carbs REAL NOT NULL CHECK(carbs >= 0),
 fat REAL NOT NULL CHECK(fat >= 0),
 confirmed INTEGER NOT NULL DEFAULT 0 CHECK(confirmed IN (0,1)),
 updated_by TEXT NOT NULL,
 updated_at TEXT NOT NULL,
 PRIMARY KEY(menu_item_id,audience)
);
-- Append-only: who changed what, and when.
CREATE TABLE menu_nutrition_history (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 menu_item_id INTEGER NOT NULL REFERENCES menu_items(id),
 audience TEXT NOT NULL,
 action TEXT NOT NULL CHECK(action IN ('save','reset','import')),
 old_value TEXT,
 new_value TEXT,
 changed_by TEXT NOT NULL,
 changed_at TEXT NOT NULL
);
CREATE INDEX idx_nutrition_history_item ON menu_nutrition_history(menu_item_id,id);
CREATE TRIGGER nutrition_history_no_update BEFORE UPDATE ON menu_nutrition_history BEGIN SELECT RAISE(ABORT,'history is append-only'); END;
CREATE TRIGGER nutrition_history_no_delete BEFORE DELETE ON menu_nutrition_history BEGIN SELECT RAISE(ABORT,'history is append-only'); END;
-- Evo Meals staff. Separate from school_admins, which are scoped to one school.
CREATE TABLE evo_admins (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 email TEXT NOT NULL UNIQUE,
 password_hash TEXT NOT NULL,
 created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
