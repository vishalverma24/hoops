package com.hoops.match;

public enum EventType {
    FG2(2), FG3(3), FT_MADE(1), FT_MISS(0), MISS(0), FOUL(0), REBOUND(0), ASSIST(0), STEAL(0), BLOCK(0), TURNOVER(0), TIMEOUT(0);

    public final int points;

    EventType(int points) {
        this.points = points;
    }
}
