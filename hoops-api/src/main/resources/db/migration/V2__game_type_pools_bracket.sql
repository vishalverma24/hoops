-- Court type, the League + Knockout rename, pools and knockout brackets.
alter table tournament add column game_type varchar(16) not null default 'FULL_COURT';
update tournament set format = 'LEAGUE_KNOCKOUT' where format = 'GROUPS_KNOCKOUT';

-- Set when the schedule is drawn: pool letter (A, B, ...) and knockout seed (1 = top seed).
alter table team add column pool varchar(4);
alter table team add column seed int;

alter table game add column stage varchar(16) not null default 'LEAGUE';  -- LEAGUE | KNOCKOUT
alter table game add column pool varchar(4);                              -- league games inside a pool
alter table game add column bracket_round int;                            -- knockout: 1 = first round
alter table game add column bracket_slot int;                             -- knockout: position in that round
create index game_bracket_idx on game(tournament_id, stage, bracket_round);
