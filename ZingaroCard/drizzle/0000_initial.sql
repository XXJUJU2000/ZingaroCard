CREATE TABLE cards (id TEXT PRIMARY KEY, owner TEXT NOT NULL, data TEXT NOT NULL, revision INTEGER NOT NULL DEFAULT 1, signed_at TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
--> statement-breakpoint
CREATE INDEX cards_owner ON cards(owner, updated_at);
--> statement-breakpoint
CREATE TABLE templates (owner TEXT PRIMARY KEY, data TEXT NOT NULL);
--> statement-breakpoint
CREATE TABLE attachments (id TEXT PRIMARY KEY, card_id TEXT NOT NULL REFERENCES cards(id), owner TEXT NOT NULL, name TEXT NOT NULL, mime TEXT NOT NULL, size INTEGER NOT NULL, created_at TEXT NOT NULL);
--> statement-breakpoint
CREATE INDEX attachments_card ON attachments(card_id, owner);
--> statement-breakpoint
CREATE TABLE audit (id TEXT PRIMARY KEY, card_id TEXT NOT NULL REFERENCES cards(id), owner TEXT NOT NULL, event TEXT NOT NULL, created_at TEXT NOT NULL);
--> statement-breakpoint
CREATE INDEX audit_card ON audit(card_id, owner, created_at);
--> statement-breakpoint
CREATE TRIGGER protect_signed_card BEFORE UPDATE OF data, signed_at ON cards WHEN OLD.signed_at IS NOT NULL BEGIN SELECT RAISE(ABORT, 'Signed cards cannot be changed'); END;
