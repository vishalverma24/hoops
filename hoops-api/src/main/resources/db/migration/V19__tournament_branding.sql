-- Branding: a wide banner and sponsor / partner logos (uploaded images as data URLs; sponsors one per line).
alter table tournament add column banner text;
alter table tournament add column sponsor_logos text;
