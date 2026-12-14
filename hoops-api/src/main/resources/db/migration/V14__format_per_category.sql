-- League, knockout or league + knockout is chosen per category when it is drawn (after registration).
-- Null for draws made before this: they keep the tournament's format.
alter table draw_setup add column format varchar(20);
