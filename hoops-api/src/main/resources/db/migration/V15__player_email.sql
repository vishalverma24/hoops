-- Players are identified by email (the same as their account's username), so their stats follow them across teams
-- and tournaments. Optional for players added before this.
alter table team_member add column email varchar(254);
-- Players who registered themselves (captains) already have an account: copy its email.
update team_member tm set email = lower(u.email) from app_user u where tm.user_id = u.id and tm.email is null;
create index if not exists team_member_email_idx on team_member (lower(email));
