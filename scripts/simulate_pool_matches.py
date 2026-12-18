#!/usr/bin/env python3
"""
Play out every pool (league-stage) match assigned to one scorer, through the same API the scorer console uses:
tip off and run the game clock, record baskets, free throws, misses, fouls and rebounds period by period,
go to overtime if it's tied, then finalise.

    python3 scripts/simulate_pool_matches.py --email scorer2@example.com
    python3 scripts/simulate_pool_matches.py --email ... --group U19 --limit 3 --delay 1   # watch it live

You type the scorer's password when asked; it isn't saved. Only matches assigned to that scorer are played
(one scorer per match), and only published, unfinished ones. Safe to stop and run again: finished matches are skipped.
Only standard-library Python.
"""
import argparse
import getpass
import json
import os
import random
import re
import sys
import time
import urllib.error
import urllib.request
import uuid

DEFAULT_API = "https://hoops-api-aqpt.onrender.com/api/v1"

# What happens on a possession, roughly like a real game. Points come from the server's rules.
EVENTS = [("FG2", 55), ("FG3", 18), ("FT_MADE", 14), ("FOUL", 13)]
# 3x3: +1 inside the arc, +2 beyond it.
EVENTS_3X3 = [("FT_MADE", 62), ("FG2", 22), ("FOUL", 16)]
POINTS = {"FG2": 2, "FG3": 3, "FT_MADE": 1}


class ApiError(Exception):
    def __init__(self, status, message):
        super().__init__(f"{status}: {message}")
        self.status = status


def call(api, method, path, body=None, token=None, headers=None):
    req = urllib.request.Request(api + path, method=method)
    req.add_header("Accept", "application/json")
    if token:
        req.add_header("Authorization", "Bearer " + token)
    for k, v in (headers or {}).items():
        req.add_header(k, v)
    data = json.dumps(body).encode() if body is not None else None
    if data is not None:
        req.add_header("Content-Type", "application/json")
    for attempt in range(3):
        try:
            with urllib.request.urlopen(req, data=data, timeout=120) as r:
                raw = r.read()
                return json.loads(raw) if raw else None
        except urllib.error.HTTPError as e:
            raw = e.read().decode(errors="replace")
            try:
                msg = json.loads(raw).get("detail") or json.loads(raw).get("message") or raw
            except ValueError:
                msg = raw
            if e.code >= 500 and attempt < 2:
                time.sleep(2)
                continue
            raise ApiError(e.code, msg) from None
        except urllib.error.URLError:
            if attempt == 2:
                raise
            time.sleep(3)


def group_key(name):
    m = re.search(r"(\d+)", (name or "").lower())
    return f"u{m.group(1)}" if m else re.sub(r"[^a-z]", "", (name or "").lower())


def clock_text(ms):
    s = max(0, ms) // 1000
    return f"{s // 60}:{s % 60:02d}"


def play(api, token, m, periods, period_ms, delay, rng):
    mid = m["id"]

    class GameOver(Exception):
        pass

    # Rosters, so events go to players (their stats build up); teams with no roster score as a team.
    try:
        box = call(api, "GET", f"/public/matches/{mid}/boxscore")
        roster = {s: [p["memberId"] for p in box[s]["players"] if p.get("memberId")] for s in ("home", "away")}
    except ApiError:
        roster = {"home": [], "away": []}

    def event(side, etype, period, ms):
        key = str(uuid.uuid4())
        body = {"side": side, "type": etype, "period": period, "clock": clock_text(ms), "idempotencyKey": key}
        # 3x3 keeps team fouls only; full court credits fouls to a player.
        if roster[side] and etype != "TIMEOUT" and not (etype == "FOUL" and EVENTS is EVENTS_3X3):
            body["playerId"] = rng.choice(roster[side])
        try:
            call(api, "POST", f"/matches/{mid}/events", body, token=token, headers={"Idempotency-Key": key})
        except ApiError as e:
            # 3x3: the server ends the game at 21 (or 2 points in overtime).
            if e.status == 409 and "final" in str(e).lower():
                raise GameOver()
            raise
        if delay:
            time.sleep(delay)

    def clock(action, **kw):
        return call(api, "POST", f"/matches/{mid}/clock", {"action": action, **kw}, token=token)

    # A slightly stronger side, so results vary.
    edge = {"home": rng.uniform(0.85, 1.15), "away": 1.0}
    start_period = max(1, m.get("period") or 1)
    if m["status"] == "LIVE":
        print("      resuming from period", start_period)
    period = start_period
    try:
        return _play_periods(api, token, m, mid, periods, period_ms, rng, edge, start_period, event, clock)
    except GameOver:
        return call(api, "GET", f"/public/matches/{mid}")


def _play_periods(api, token, m, mid, periods, period_ms, rng, edge, start_period, event, clock):
    period = start_period
    while True:
        if period != (m.get("period") or 1) or m["status"] == "SCHEDULED":
            clock("PERIOD", period=period)
        clock("START")
        length = period_ms if period <= periods else 5 * 60_000
        possessions = max(6, int(length / 60_000 * rng.uniform(2.2, 3.0)))
        for i in range(possessions):
            ms = int(length * (1 - (i + 1) / (possessions + 1)))
            side = "home" if rng.random() < edge["home"] / (edge["home"] + edge["away"]) else "away"
            etype = rng.choices([e for e, _ in EVENTS], weights=[w for _, w in EVENTS])[0]
            event(side, etype, period, ms)
        clock("PAUSE")
        cur = call(api, "GET", f"/public/matches/{mid}")
        if period >= periods and cur["homeScore"] != cur["awayScore"]:
            break
        if period >= periods + 3:  # still level after 3 overtimes: one more point settles it
            event(rng.choice(["home", "away"]), "FT_MADE", period, 1000)
            break
        period += 1
        m = cur
    final = call(api, "POST", f"/matches/{mid}/finalize", {"version": cur.get("version")}, token=token)
    return final


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--api", default=os.environ.get("HOOPS_API", DEFAULT_API))
    ap.add_argument("--email", help="the scorer's sign-in email (asked if left out)")
    ap.add_argument("--tournament", default="December Cup")
    ap.add_argument("--group", help="only this age group, e.g. U19 or Senior")
    ap.add_argument("--limit", type=int, default=0, help="play at most this many matches")
    ap.add_argument("--delay", type=float, default=0.0, help="seconds between events, to watch it live (e.g. 1)")
    ap.add_argument("--seed", type=int, help="repeatable random results")
    args = ap.parse_args()
    api = args.api.rstrip("/")
    rng = random.Random(args.seed)

    email = args.email or input("Scorer email: ").strip()
    password = getpass.getpass(f"Password for {email}: ")
    print(f"Connecting to {api} (the first call can take a minute while Render wakes up)...")
    auth = call(api, "POST", "/auth/login", {"email": email, "password": password})
    token, me = auth["accessToken"], auth["user"]
    print(f"Signed in as {me['name']} ({me['role']})")

    tournaments = call(api, "GET", "/public/tournaments")
    t = next((x for x in tournaments if x["name"].strip().lower() == args.tournament.strip().lower()), None)
    if not t:
        sys.exit(f"No tournament called '{args.tournament}'. Found: {', '.join(x['name'] for x in tournaments)}")
    rules = t.get("rules") or {}
    periods = int(rules.get("periods") or 4)
    if t.get("gameType") == "HALF_COURT":
        global EVENTS
        EVENTS = EVENTS_3X3
    period_ms = int(rules.get("periodMinutes") or 10) * 60_000

    def wanted(m):
        return (m["tournamentId"] == t["id"] and m.get("stage") == "LEAGUE"
                and (not args.group or group_key(m.get("ageGroupName")) == group_key(args.group)))

    # What's left in the pools, and who is down to score it.
    pool = [m for m in call(api, "GET", f"/public/tournaments/{t['id']}/matches") if wanted(m)]
    left = [m for m in pool if m["status"] != "FINAL" and not m.get("walkoverWinner")]
    mine = [m for m in call(api, "GET", "/scorer/matches", token=token) if wanted(m)]
    if me["role"] == "ADMIN":  # admins see every match: keep the ones assigned to them, or to nobody
        mine = [m for m in mine if m.get("scorerId") in (None, me["id"])]
    others = len(left) - len(mine)
    print(f"{t['name']}: {len(pool)} pool matches, {len(pool) - len(left)} already finished, "
          f"{len(mine)} for {me['name']} to play" + (f", {others} assigned to someone else or unassigned" if others > 0 else ""))
    if not pool:
        sys.exit("No published pool matches. Publish the fixtures on the Admin page first.")
    if not left:
        sys.exit("Every pool match is already finished.")
    if not mine:
        sys.exit(f"Nothing assigned to {me['name']}. Assign them to the pool matches on the Admin page.")

    todo = mine[: args.limit] if args.limit else mine
    done, failed = 0, []
    for n, m in enumerate(todo, 1):
        label = f"{m['home']['name']} vs {m['away']['name']}"
        where = " · ".join(x for x in [m.get("ageGroupName"), f"Pool {m['pool']}" if m.get("pool") else None] if x)
        print(f"  [{n}/{len(todo)}] {where}: {label} ...", end="", flush=True)
        try:
            f = play(api, token, m, periods, period_ms, args.delay, rng)
            done += 1
            print(f" {f['homeScore']}–{f['awayScore']}" + (" (OT)" if f.get("period", 0) > periods else ""))
        except ApiError as e:
            failed.append(f"{label}: {e}")
            print(f" FAILED {e}")
            if e.status == 401:
                sys.exit("Signed out (token expired?). Run again to carry on.")

    print(f"\nDone: {done} played, {len(failed)} failed. Standings and Results update on the site.")
    for line in failed[:10]:
        print("  -", line)
    sys.exit(1 if failed else 0)


if __name__ == "__main__":
    main()
