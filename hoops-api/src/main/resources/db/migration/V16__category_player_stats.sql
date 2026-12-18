-- Player-level stats are opt-in per category (e.g. only Senior Boys).
alter table age_group add column player_stats boolean not null default false;
