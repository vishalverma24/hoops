-- Age groups: each is its own competition inside a tournament (own teams, fixtures, standings, bracket).
-- A tournament with no age groups is one competition, as before.
create table age_group (
  id            uuid primary key,
  tournament_id uuid        not null references tournament(id) on delete cascade,
  name          varchar(40) not null,
  max_age       int,                        -- oldest allowed age; null = no limit (Senior)
  sort          int         not null default 0,
  unique (tournament_id, name)
);
create index age_group_tournament_idx on age_group(tournament_id);

alter table team add column age_group_id uuid references age_group(id);
alter table game add column age_group_id uuid references age_group(id);
create index team_age_group_idx on team(age_group_id);
create index game_age_group_idx on game(age_group_id);
