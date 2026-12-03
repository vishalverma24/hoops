-- How the Admin set up each competition's draw (one per tournament, or per age group).
create table draw_setup (
  id             uuid primary key,
  tournament_id  uuid not null references tournament(id) on delete cascade,
  age_group_id   uuid references age_group(id) on delete cascade,
  pools          int not null default 0,
  per_pool       int not null default 0,   -- League + Knockout: qualifiers from each pool
  best_others    int not null default 0,   -- then the best of the rest from the combined standings
  knockout_teams int not null default 0,   -- 4, 8, 16 or 32 (Knockout format: every team)
  courts         int not null default 2,
  first_game     time not null default '10:00',
  slot_minutes   int not null default 90,
  round_gap_days int not null default 7,
  start_date     date
);
create index draw_setup_tournament_idx on draw_setup(tournament_id);
