package com.hoops.match;

import com.hoops.tournament.GameType;

/**
 * FT_MADE = 1 point (any 1-point basket; not only free throws), FG2 = 2, FG3 = 3, on full court and 3x3.
 * The court type is passed in so a different scoring can be added later in one place.
 */
public enum EventType {
    FG2, FG3, FT_MADE, FT_MISS, MISS, FOUL, REBOUND, ASSIST, STEAL, BLOCK, TURNOVER, TIMEOUT;

    public int points(GameType gameType) {
        return switch (this) {
            case FG2 -> 2;
            case FG3 -> 3;
            case FT_MADE -> 1;
            default -> 0;
        };
    }
}
