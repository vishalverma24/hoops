-- Custom match: a one-off game the Admin sets up by typing two team names and the players' names.
-- It is stored as a tiny tournament of its own (one category, two teams, one game) marked custom,
-- so scoring, the live page, the overlay and box scores work unchanged. Custom ones are left out of tournament lists.
alter table tournament add column custom boolean not null default false;
