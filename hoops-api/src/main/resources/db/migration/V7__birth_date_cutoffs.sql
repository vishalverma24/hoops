-- Age groups use a birth-date cutoff: players must be born on or after this date. Null = no limit (Senior).
alter table age_group add column born_on_or_after date;
update age_group g
   set born_on_or_after = make_date(extract(year from t.start_date)::int - g.max_age, 1, 1)
  from tournament t
 where t.id = g.tournament_id and g.max_age is not null;
alter table age_group drop column max_age;

-- Players give a date of birth; age is worked out from it. The old age column stays for earlier entries.
alter table team_member add column dob date;
