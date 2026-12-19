-- Draw stages: an optional second league (super league) for the top N after the first stage, and an optional
-- 3rd-place match between the semi-final losers. knockout_teams can now be 0 (a league table decides the winner).
alter table draw_setup add column second_league_teams int not null default 0;
alter table draw_setup add column third_place boolean not null default false;
