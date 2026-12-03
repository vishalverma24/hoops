-- Each account records whether it captains a team and/or scores, plus a contact number (10 digits).
alter table app_user add column phone   varchar(20);
alter table app_user add column captain boolean not null default false;
alter table app_user add column scorer  boolean not null default false;

update app_user u set captain = true
 where exists (select 1 from team_member m where m.user_id = u.id and m.captain);
update app_user u set scorer = true
 where u.role = 'SCORER' or exists (select 1 from tournament_scorer s where s.user_id = u.id);
update app_user u set phone = (
  select m.phone from team_member m
   where m.user_id = u.id and m.phone is not null
   order by m.created_at desc limit 1)
 where u.phone is null;
