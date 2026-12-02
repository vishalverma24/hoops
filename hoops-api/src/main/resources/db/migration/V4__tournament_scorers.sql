-- Scorers belong to tournaments. One account can be added to several tournaments.
create table tournament_scorer (
  tournament_id uuid not null references tournament(id) on delete cascade,
  user_id       uuid not null references app_user(id) on delete cascade,
  primary key (tournament_id, user_id)
);
create index tournament_scorer_user_idx on tournament_scorer(user_id);

-- Keep existing assignments valid: a scorer already assigned to a game belongs to that tournament.
insert into tournament_scorer (tournament_id, user_id)
select distinct g.tournament_id, g.scorer_id
from game g join app_user u on u.id = g.scorer_id
where g.scorer_id is not null and u.role = 'SCORER'
on conflict do nothing;
