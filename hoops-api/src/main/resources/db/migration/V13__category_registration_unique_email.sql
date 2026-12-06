-- Registration can be closed per category, besides the tournament-wide switch.
alter table age_group add column registration_open boolean not null default true;

-- One account per email, whatever the capitals (the app already lowercases; this makes the database enforce it).
create unique index if not exists app_user_email_lower_uq on app_user (lower(email));
