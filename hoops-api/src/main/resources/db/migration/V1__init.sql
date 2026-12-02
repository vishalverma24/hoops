-- Hoops schema v1. Owned by Flyway: never edit after it has run; add V2__... instead.

create table app_user (
  id            uuid primary key,
  name          varchar(80)  not null,
  email         varchar(160) not null unique,
  password_hash varchar(100) not null,
  role          varchar(16)  not null,          -- ADMIN | SCORER | PLAYER
  created_at    timestamptz  not null default now()
);

create table tournament (
  id                    uuid primary key,
  name                  varchar(80)  not null,
  short_code            varchar(4)   not null,
  format                varchar(20)  not null,  -- LEAGUE | KNOCKOUT | GROUPS_KNOCKOUT
  status                varchar(20)  not null,  -- DRAFT | PUBLISHED | IN_PROGRESS | COMPLETED
  start_date            date         not null,
  end_date              date         not null,
  venue                 varchar(120) not null,
  max_teams             int          not null,
  registration_open     boolean      not null,
  registration_deadline date,
  periods               int          not null,
  period_minutes        int          not null,
  points_win            int          not null,
  points_loss           int          not null,
  team_foul_bonus       int          not null,
  min_players           int          not null,
  max_players           int          not null,
  created_at            timestamptz  not null default now()
);

create table team (
  id            uuid primary key,
  tournament_id uuid        not null references tournament(id) on delete cascade,
  name          varchar(60) not null,
  short_code    varchar(4)  not null,
  status        varchar(16) not null,           -- PENDING | APPROVED | REJECTED
  created_at    timestamptz not null default now(),
  unique (tournament_id, name)
);
create index team_tournament_idx on team(tournament_id);

-- A player's place on a team in one tournament. captain = true for the team's creator.
create table team_member (
  id         uuid primary key,
  team_id    uuid        not null references team(id) on delete cascade,
  user_id    uuid        not null references app_user(id),
  jersey_no  int,
  position   varchar(4),
  captain    boolean     not null default false,
  status     varchar(16) not null,              -- PENDING | APPROVED | REJECTED
  created_at timestamptz not null default now(),
  unique (team_id, user_id)
);
create unique index team_member_one_captain on team_member(team_id) where captain;
create index team_member_user_idx on team_member(user_id);

create table game (
  id            uuid primary key,
  tournament_id uuid        not null references tournament(id) on delete cascade,
  round         varchar(40) not null,
  court         varchar(40) not null,
  scheduled_at  timestamptz not null,
  status        varchar(16) not null,           -- SCHEDULED | LIVE | FINAL
  period        int         not null default 0,
  clock         varchar(8),
  home_team_id  uuid        not null references team(id),
  away_team_id  uuid        not null references team(id),
  home_score    int         not null default 0,
  away_score    int         not null default 0,
  scorer_id     uuid        references app_user(id),
  version       int         not null default 0  -- optimistic locking
);
create index game_tournament_idx on game(tournament_id);
create index game_scorer_idx on game(scorer_id);
create index game_status_idx on game(status);

-- Source of truth for scores and fouls. idempotency_key makes offline retries safe.
create table game_event (
  id              uuid primary key,
  match_id        uuid        not null references game(id) on delete cascade,
  idempotency_key varchar(64) not null unique,
  side            varchar(4)  not null,         -- home | away
  type            varchar(16) not null,
  period          int         not null,
  clock           varchar(8),
  member_id       uuid        references team_member(id),
  player_name     varchar(80),
  jersey_no       int,
  note            varchar(120),
  created_by      uuid,
  created_at      timestamptz not null default now()
);
create index game_event_match_idx on game_event(match_id, created_at);
