-- A tournament's logo: a built-in image the website ships with ("/logos/agra.webp") or a small uploaded one (data URL).
alter table tournament add column logo text;
