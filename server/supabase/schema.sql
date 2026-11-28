-- Fowl Play backend kit (spec §10, v0.3). Not deployed in v0.2.
-- Puzzles are regenerated from the date seed by the engine; `days` only caches them.

create table if not exists days (
  id             bigint generated always as identity primary key,
  puzzle_no      int  not null unique,
  date           date not null unique,
  seed           bigint not null,
  chicken        text not null check (chicken in ('clucky','dottie','pip','henrietta','gerty','nugget','earl')),
  bales_json     jsonb not null,
  corn_json      jsonb not null default '[]'::jsonb,
  best           int  not null,
  par            int  not null,
  solution_json  jsonb not null,
  engine_version text not null,
  created_at     timestamptz not null default now(),
  unique (date, engine_version)
);

create table if not exists plays (
  id             bigint generated always as identity primary key,
  user_id        uuid not null references auth.users (id) on delete cascade,
  day_id         bigint not null references days (id) on delete cascade,
  moves_json     jsonb not null,            -- fence cells in placement order (final run)
  fences         int  not null,             -- placed fences + undos (spec §4.1)
  undos          int  not null check (undos between 0 and 3),
  result         text not null check (result in ('cooped','escaped')),
  egg            text not null check (egg in ('golden','brown','white','cracked')),
  call           text,                      -- the rule text the player called, if any
  called_right   boolean not null default false,
  time_ms        int  not null check (time_ms >= 0),
  engine_version text not null,
  verified       boolean not null default false,
  created_at     timestamptz not null default now(),
  unique (user_id, day_id)                  -- one scored run per day
);
create index if not exists plays_day_rank on plays (day_id, result, fences, time_ms);

create table if not exists leagues (
  id      bigint generated always as identity primary key,
  tier    text not null check (tier in ('coop','barnyard','county_fair','blue_ribbon')),
  week    date not null,                   -- Monday of the league week
  members uuid[] not null default '{}'
);

create table if not exists flocks (
  id          bigint generated always as identity primary key,
  name        text not null check (char_length(name) between 1 and 40),
  invite_code text not null unique,
  owner_id    uuid not null references auth.users (id) on delete cascade,
  created_at  timestamptz not null default now()
);

create table if not exists flock_members (
  flock_id bigint not null references flocks (id) on delete cascade,
  user_id  uuid   not null references auth.users (id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (flock_id, user_id)
);

create table if not exists henhouse (
  user_id          uuid not null references auth.users (id) on delete cascade,
  chicken          text not null,
  met              boolean not null default true,
  times_cooped     int not null default 0,
  best_egg         text check (best_egg in ('golden','brown','white','cracked')),
  rule_revealed    boolean not null default false,
  called_correctly boolean not null default false,
  primary key (user_id, chicken)
);

-- ---------- row level security ----------
alter table days          enable row level security;
alter table plays         enable row level security;
alter table leagues       enable row level security;
alter table flocks        enable row level security;
alter table flock_members enable row level security;
alter table henhouse      enable row level security;

-- Puzzles and results are public to read. Only the service role (the edge function) writes days.
create policy days_read on days for select using (true);
create policy plays_read on plays for select using (true);
create policy leagues_read on leagues for select using (true);

-- Plays are written by submit-play with the service role after replay validation.
-- A user may only ever see a write path for their own rows (no direct client insert of verified plays).
create policy plays_insert_own on plays for insert with check (auth.uid() = user_id and verified = false);
create policy plays_update_none on plays for update using (false);
create policy plays_delete_own on plays for delete using (auth.uid() = user_id);

create policy flocks_read on flocks for select using (true);
create policy flocks_insert_own on flocks for insert with check (auth.uid() = owner_id);
create policy flocks_update_own on flocks for update using (auth.uid() = owner_id);
create policy flocks_delete_own on flocks for delete using (auth.uid() = owner_id);

create policy flock_members_read on flock_members for select using (true);
create policy flock_members_join on flock_members for insert with check (auth.uid() = user_id);
create policy flock_members_leave on flock_members for delete using (auth.uid() = user_id);

create policy henhouse_read_own on henhouse for select using (auth.uid() = user_id);
create policy henhouse_write_own on henhouse for insert with check (auth.uid() = user_id);
create policy henhouse_update_own on henhouse for update using (auth.uid() = user_id);
