#!/usr/bin/env python3
"""
Play a tournament through to its winner, as the Admin: finish the remaining league games, draw and publish each
next stage (super league, quarter-final, semi-final, Final, 3rd-place match), play it, and repeat until every
category has a champion. The tournament then completes by itself.

    python3 scripts/finish_tournament.py                      # Agra Cup on the TEST server
    python3 scripts/finish_tournament.py --tournament "PlayBall Cup"
    python3 scripts/finish_tournament.py --delay 0.5          # slower, to watch it live on the site

You type the Admin's email and password when asked; neither is saved. Games are played through the same API the
scorer console uses (clock, baskets, fouls, overtime, finalise), so player stats and box scores fill in too.
Safe to stop and run again: it carries on from wherever the tournament is. Only standard-library Python.
"""
import argparse
import getpass
import os
import random
import sys
import time

import simulate_pool_matches as sim
from simulate_pool_matches import ApiError, call, play

TEST_API = "https://hoops-api-test.onrender.com/api/v1"


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--api", default=os.environ.get("HOOPS_API", TEST_API), help="default: the TEST server")
    ap.add_argument("--tournament", default="Agra Cup")
    ap.add_argument("--email", help="the Admin's sign-in email (asked if left out)")
    ap.add_argument("--delay", type=float, default=0.0, help="seconds between events, to watch live")
    ap.add_argument("--seed", type=int, help="repeatable random results")
    args = ap.parse_args()
    api = args.api.rstrip("/")
    rng = random.Random(args.seed)

    email = args.email or input("Admin email: ").strip()
    password = getpass.getpass(f"Password for {email}: ")
    print(f"Connecting to {api} (the first call can take a minute while Render wakes up)...")
    auth = call(api, "POST", "/auth/login", {"email": email, "password": password})
    token, me = auth["accessToken"], auth["user"]
    if me["role"] != "ADMIN":
        sys.exit(f"{me['name']} isn't an Admin: drawing the next rounds needs an Admin account.")
    print(f"Signed in as {me['name']} (Admin)")

    tournaments = call(api, "GET", "/public/tournaments")
    t = next((x for x in tournaments if x["name"].strip().lower() == args.tournament.strip().lower()), None)
    if not t:
        sys.exit(f"No tournament called '{args.tournament}'. Found: {', '.join(x['name'] for x in tournaments)}")
    tid = t["id"]
    rules = t.get("rules") or {}
    periods = int(rules.get("periods") or 4)
    period_ms = int(rules.get("periodMinutes") or 10) * 60_000
    if t.get("gameType") == "HALF_COURT":
        sim.EVENTS = sim.EVENTS_3X3  # 3x3: +1 / +2, the server ends games at 21
    print(f"{t['name']} · {t['status']} · {t.get('progressLabel') or ''}")

    played, steps = 0, 0
    for _ in range(60):  # plenty for pools → super league → round of 32 … Final
        dash = call(api, "GET", f"/admin/tournaments/{tid}/dashboard", token=token)
        divisions = dash.get("divisions") or [{"ageGroupId": None, "name": t["name"], "next": None}]
        progressed = False
        for d in divisions:
            gid, name = d.get("ageGroupId"), d.get("name") or t["name"]
            q = f"?group={gid}" if gid else ""
            nxt = d.get("next") or {}
            action = nxt.get("action")
            if action == "PUBLISH":
                call(api, "POST", f"/admin/tournaments/{tid}/schedule/publish{q}", token=token)
                print(f"  {name}: published · {nxt.get('label', '').replace('Publish ', '')}")
                steps += 1
                progressed = True
            elif action == "NEXT_ROUND":
                created = call(api, "POST", f"/admin/tournaments/{tid}/schedule/next{q}", token=token) or []
                rounds = sorted({m["round"].split(" · ")[0] for m in created})
                print(f"  {name}: drew {', '.join(rounds) or nxt.get('label')} ({len(created)} game{'s' if len(created) != 1 else ''})")
                steps += 1
                progressed = True
            elif action == "DRAW":
                print(f"  {name}: not drawn yet. Set up and draw its fixtures on the Admin page first.")

        # Play every published game that isn't finished yet (in date order).
        games = [m for m in call(api, "GET", f"/public/tournaments/{tid}/matches")
                 if m["status"] != "FINAL" and not m.get("walkoverWinner")]
        games.sort(key=lambda m: (m.get("scheduledAt") or "", m.get("bracketRound") or 0))
        for m in games:
            label = f"{m['home']['name']} vs {m['away']['name']}"
            where = " · ".join(x for x in [m.get("ageGroupName"), m.get("round"), f"Pool {m['pool']}" if m.get("pool") else None] if x)
            print(f"    {where}: {label} ...", end="", flush=True)
            try:
                f = play(api, token, m, periods, period_ms, args.delay, rng)
                played += 1
                print(f" {f['homeScore']}–{f['awayScore']}" + (" (OT)" if (f.get("period") or 0) > periods else ""))
            except ApiError as e:
                print(f" FAILED {e}")
                if e.status == 401:
                    sys.exit("Signed out (token expired?). Run again to carry on.")
            progressed = True

        if not progressed:
            break
        time.sleep(0.5)

    # Who won.
    results = call(api, "GET", f"/public/tournaments/{tid}/results")
    final = next((x for x in call(api, "GET", "/public/tournaments") if x["id"] == tid), t)
    print(f"\n{played} games played, {steps} stages drawn/published. {t['name']} is now {final['status']}.")
    for r in results:
        cat = r.get("ageGroupName") or t["name"]
        if r.get("champion"):
            line = f"  {cat}: 🏆 {r['champion']['name']}"
            if r.get("runnerUp"):
                line += f" · 🥈 {r['runnerUp']['name']}"
            if r.get("third"):
                line += f" · 🥉 {r['third']['name']}"
            if r.get("winnerScore") is not None:
                line += f" (Final {r['winnerScore']}–{r['runnerUpScore']})"
            print(line)
        else:
            print(f"  {cat}: not decided yet")
    if final["status"] != "COMPLETED":
        print("Not completed yet: check the Admin page for anything waiting (e.g. a category not drawn).")


if __name__ == "__main__":
    main()
