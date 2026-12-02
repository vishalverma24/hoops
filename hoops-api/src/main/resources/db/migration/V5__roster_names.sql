-- Players are added to a roster by the captain, by name. They don't need an account.
alter table team_member add column name varchar(80);
update team_member m set name = u.name from app_user u where u.id = m.user_id;
alter table team_member alter column name set not null;
alter table team_member alter column user_id drop not null;

-- Contact number per roster entry (required for new entries; older rows may be empty).
-- Visible only to the team's captain and to Admins.
alter table team_member add column phone varchar(20);

-- Player age (required for new entries; older rows may be empty). Captain and Admins only.
alter table team_member add column age int;
