-- ---------------------------------------------------------------------------
-- Viz Pick Web: the database and the rules.
--
-- Everything lives in the schema "game", which the web API does not show. A phone can only call
-- the functions in "public" (the "functions" migration). They roll the labels, move them between
-- books and check every step, so nobody can edit their own book.
--
-- Each of those functions locks the player's row first (game.enter), so two taps, or two phones
-- on one account, take turns. A swap locks both players, always in the same order, and then the swap.
-- ---------------------------------------------------------------------------
create schema game;
revoke all on schema game from public;

-- the numbers to tune. src/config/data.ts has the same ones for the texts; tests/db.test.ts compares them
create table game.rules (
  one boolean primary key default true check (one),
  batch_size int not null,
  odds numeric[] not null,             -- out of 100, commons first
  legendary_after int not null,
  max_waiting int not null,
  misprints int not null,              -- how many kinds, without the clean print
  misprint_odds numeric not null,
  reprint_cost int not null,
  reprint_choose_max int not null
);

create table game.labels (
  id smallint primary key,
  set_no smallint not null,            -- place in SETS
  rarity smallint not null check (rarity between 0 and 4)
);

create table game.players (
  id uuid primary key references auth.users (id) on delete cascade,
  name text not null check (name = btrim(name) and char_length(name) between 1 and 14),
  -- a player's day starts at their own midnight. last_day only ever moves forward
  tz text not null default 'UTC',
  start_day date not null,
  last_day date not null,
  waiting int not null default 1 check (waiting >= 0),
  dry int not null default 0,          -- batches in a row without a legendary
  batch bigint,                        -- the one on the printer, or the last one
  swaps int not null default 0,
  done jsonb not null default '{}',    -- set -> how many labels it had when it was celebrated
  dev boolean not null default false,
  dev_tries int not null default 0,
  -- the last thing this player did, so a repeat after a lost answer gives the same answer
  last_req uuid,
  last_got jsonb,
  created_at timestamptz not null default now()
);
create unique index players_name on game.players (lower(name));

create table game.copies (
  player uuid not null references game.players (id) on delete cascade,
  label smallint not null references game.labels (id),
  misprint smallint not null check (misprint >= 0),
  n int not null check (n >= 0),
  primary key (player, label, misprint)
);

create table game.batches (
  id bigint generated always as identity primary key,
  player uuid not null references game.players (id) on delete cascade,
  kind text not null check (kind in ('daily', 'extra', 'show')),
  labels smallint[] not null,
  misprints smallint[] not null,
  fresh boolean[] not null default '{}',
  printed int not null default 0,
  created_at timestamptz not null default now()
);
create index batches_player on game.batches (player);
alter table game.players add foreign key (batch) references game.batches (id) on delete set null;
create index players_batch on game.players (batch);

create table game.reprints (
  id bigint generated always as identity primary key,
  player uuid not null references game.players (id) on delete cascade,
  used jsonb not null,
  label smallint not null references game.labels (id),
  misprint smallint not null,
  created_at timestamptz not null default now()
);
create index reprints_player on game.reprints (player);

-- a = who offers, b = who scans the code and says yes. nothing moves until a confirms
create table game.swaps (
  id bigint generated always as identity primary key,
  code text not null,
  a uuid not null references game.players (id) on delete cascade,
  a_label smallint not null references game.labels (id),
  a_misprint smallint not null,
  b uuid references game.players (id) on delete cascade,
  b_label smallint references game.labels (id),
  b_misprint smallint,
  status text not null default 'open' check (status in ('open', 'agreed', 'done', 'cancelled')),
  b_new boolean,
  b_seen boolean not null default false,
  created_at timestamptz not null default now(),
  done_at timestamptz,
  check (a <> b),
  check (status not in ('agreed', 'done') or (b is not null and b_label is not null and b_misprint is not null))
);
create unique index swaps_code on game.swaps (code) where status in ('open', 'agreed');
create unique index swaps_a on game.swaps (a) where status in ('open', 'agreed');
create unique index swaps_b on game.swaps (b) where status = 'agreed';
create index swaps_b_all on game.swaps (b);
create index swaps_a_all on game.swaps (a);

-- things only the owner sets, by hand: dev_code = the SHA-256 of the dev options code
create table game.secrets (key text primary key, value text not null);

-- no table can be reached from the web API: the schema is closed, and so is every table in it
alter table game.rules enable row level security;
alter table game.labels enable row level security;
alter table game.players enable row level security;
alter table game.copies enable row level security;
alter table game.batches enable row level security;
alter table game.reprints enable row level security;
alter table game.swaps enable row level security;
alter table game.secrets enable row level security;
