-- Compare compatibility forms and case without replacing the displayed nickname.
ALTER TABLE "users" ADD COLUMN "nickname_key" TEXT
  GENERATED ALWAYS AS (lower(btrim(normalize("nickname", NFKC)))) STORED NOT NULL;
CREATE UNIQUE INDEX "users_nickname_key_key" ON "users" ("nickname_key");
