-- Courts the venue has (the draw's default). Existing tournaments: 2.
alter table tournament add column courts int not null default 2;

-- Fixtures are drafted first (Admins only), then published. Existing matches are already published.
alter table game add column published boolean not null default true;
