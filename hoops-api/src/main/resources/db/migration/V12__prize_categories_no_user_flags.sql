-- Cash prize pool shown on the tournament card (whole rupees; null = not announced).
alter table tournament add column prize_pool bigint;

-- Categories: the same age can run separately for boys and girls, each with its own team limit and draw.
-- gender: OPEN, BOYS or GIRLS. max_teams: null = the tournament's default.
alter table age_group add column gender varchar(10) not null default 'OPEN';
alter table age_group add column max_teams integer;

-- Captain and scorer are no longer flags on the account: whoever registers a team captains it,
-- and scorers are whoever the Admin adds to a tournament.
alter table app_user drop column captain;
alter table app_user drop column scorer;
