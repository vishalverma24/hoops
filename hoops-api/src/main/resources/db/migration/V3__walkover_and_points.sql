-- Walkover: the side ('home' | 'away') that turned up when the other did not. Null for a played game.
alter table game add column walkover_winner varchar(4);

-- Table points are now win 3, loss 0 for every tournament.
update tournament set points_win = 3, points_loss = 0;
