#!/usr/bin/env python3
"""
Fill a tournament with test teams, the way real captains would: each test captain signs up, signs in and
registers a team (with 5 more players) through the public API.

    python3 scripts/seed_test_teams.py                      # December Cup: Senior 16, U19 24, U16 24
    python3 scripts/seed_test_teams.py --approve            # ...then approve them (asks for your admin sign-in)
    python3 scripts/seed_test_teams.py --tournament "X" --teams "Senior=8,U19=8"
    python3 scripts/seed_test_teams.py --api https://hoops-api-test.onrender.com/api/v1 \
        --tournament "Stadium New Year Cup" --teams "Senior=4" --random   # random team and player names

Safe to run again: existing test captains sign in, teams already registered are skipped.
Test captains are <tournament>-<group>-<nn>@example.com (e.g. decembercup-u19-07@example.com); their shared password and teams are saved to
~/hoops-test-captains.csv (outside the repo, so it is never committed).
Only standard-library Python, no installs.
"""
import argparse
import csv
import datetime as dt
import getpass
import json
import os
import re
import secrets
import sys
import urllib.error
import urllib.request

DEFAULT_API = "https://hoops-api-aqpt.onrender.com/api/v1"
CSV_PATH = os.path.expanduser("~/hoops-test-captains.csv")
PASSWORD_PATH = os.path.expanduser("~/.hoops-test-password")
PLAYERS_PER_TEAM = 5  # plus the captain; capped by the tournament's max roster

# --random: team and player names drawn from these (same names every run for the same tournament).
TEAM_PLACES = ["Agra", "Mathura", "Delhi", "Jaipur", "Lucknow", "Kanpur", "Noida", "Gwalior", "Aligarh", "Bharatpur",
               "Firozabad", "Etawah", "Meerut", "Jhansi", "Varanasi", "Prayagraj"]
TEAM_MASCOTS = ["Hawks", "Tigers", "Strikers", "Warriors", "Falcons", "Titans", "Blazers", "Rockets", "Panthers", "Kings",
                "Wolves", "Thunder", "Royals", "Spartans", "Chargers", "Lions"]
FIRST_NAMES = ["Aarav", "Vivaan", "Aditya", "Arjun", "Rohan", "Karan", "Rahul", "Ankit", "Sahil", "Yash", "Nikhil", "Varun",
               "Kunal", "Manish", "Rohit", "Sumit", "Aman", "Gaurav", "Harsh", "Ishaan", "Kabir", "Mohit", "Pranav", "Rishabh",
               "Saurabh", "Tarun", "Uday", "Vikas", "Yuvraj", "Zaid", "Dhruv", "Lakshay"]
LAST_NAMES = ["Sharma", "Verma", "Singh", "Gupta", "Yadav", "Chauhan", "Agarwal", "Jain", "Mishra", "Pandey", "Tiwari",
              "Saxena", "Rathore", "Malhotra", "Kapoor", "Bansal", "Goyal", "Mehta", "Joshi", "Rawat"]


class ApiError(Exception):
    def __init__(self, status, message):
        super().__init__(f"{status}: {message}")
        self.status = status


def call(api, method, path, body=None, token=None):
    req = urllib.request.Request(api + path, method=method)
    req.add_header("Accept", "application/json")
    if token:
        req.add_header("Authorization", "Bearer " + token)
    data = None
    if body is not None:
        data = json.dumps(body).encode()
        req.add_header("Content-Type", "application/json")
    try:
        # Render's free tier can take ~60s to wake up.
        with urllib.request.urlopen(req, data=data, timeout=120) as r:
            raw = r.read()
            return json.loads(raw) if raw else None
    except urllib.error.HTTPError as e:
        raw = e.read().decode(errors="replace")
        try:
            msg = json.loads(raw).get("detail") or json.loads(raw).get("message") or raw
        except ValueError:
            msg = raw
        raise ApiError(e.code, msg) from None


def group_key(name):
    """'Under 19' / 'U19' -> 'u19', 'Senior' -> 'senior'."""
    n = name.lower()
    m = re.search(r"(\d+)", n)
    return f"u{m.group(1)}" if m else re.sub(r"[^a-z]", "", n)


def dob_for(group):
    """A date of birth that fits the group: a year after its cut-off, or an adult for open groups."""
    cut = group.get("bornOnOrAfter")
    if not cut:
        return "1998-05-15"
    d = dt.date.fromisoformat(cut) + dt.timedelta(days=200)
    return min(d, dt.date.today() - dt.timedelta(days=400)).isoformat()


def test_password():
    if os.path.exists(PASSWORD_PATH):
        return open(PASSWORD_PATH).read().strip()
    pw = "Test-" + secrets.token_urlsafe(9)
    with open(PASSWORD_PATH, "w") as f:
        f.write(pw)
    os.chmod(PASSWORD_PATH, 0o600)
    return pw


def sign_in(api, email, name, password):
    try:
        return call(api, "POST", "/auth/signup", {"name": name, "email": email, "password": password})["accessToken"]
    except ApiError as e:
        if e.status != 409:
            raise
        return call(api, "POST", "/auth/login", {"email": email, "password": password})["accessToken"]


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--api", default=os.environ.get("HOOPS_API", DEFAULT_API))
    ap.add_argument("--tournament", default="December Cup")
    ap.add_argument("--teams", default="Senior=16,U19=24,U16=24", help="group=count, comma separated")
    ap.add_argument("--approve", action="store_true", help="approve the test teams afterwards (admin sign-in)")
    ap.add_argument("--players", type=int, help="players besides the captain (default: as many as the roster allows, up to 5; 0 = captain only)")
    ap.add_argument("--random", action="store_true", help="realistic random team and player names and jersey numbers")
    ap.add_argument("--prefix", help="start of the test emails (default: from the tournament name, e.g. 'abacup')")
    args = ap.parse_args()
    api = args.api.rstrip("/")

    wanted = {}
    for part in args.teams.split(","):
        k, v = part.split("=")
        wanted[group_key(k.strip())] = int(v)

    print(f"Connecting to {api} (the first call can take a minute while Render wakes up)...")
    tournaments = call(api, "GET", "/public/tournaments")
    t = next((x for x in tournaments if x["name"].strip().lower() == args.tournament.strip().lower()), None)
    if not t:
        sys.exit(f"No published tournament called '{args.tournament}'. Found: {', '.join(x['name'] for x in tournaments)}")
    print(f"Tournament: {t['name']}  (registration {'open' if t['registrationOpen'] else 'CLOSED'}, "
          f"max {t['maxTeams']} teams per age group)")
    if not t["registrationOpen"]:
        sys.exit("Registration is closed. Open it in Manage, then run this again.")

    groups = {group_key(g["name"]): g for g in t.get("ageGroups") or []}
    missing = [k for k in wanted if k not in groups]
    if missing:
        sys.exit(f"Age groups not found: {', '.join(missing)}. The tournament has: {', '.join(g['name'] for g in groups.values())}")
    for k, n in wanted.items():
        if n > t["maxTeams"]:
            print(f"  ! {groups[k]['name']}: you asked for {n} teams but the limit is {t['maxTeams']}. "
                  f"Raise 'Max teams' in Manage or only {t['maxTeams']} can be approved.")

    rules = t.get("rules") or {}
    max_roster = int(rules.get("maxPlayers") or PLAYERS_PER_TEAM + 1)
    extra = max(0, min(PLAYERS_PER_TEAM, max_roster - 1))
    if args.players is not None:
        extra = max(0, min(args.players, max_roster - 1))
    prefix = args.prefix or re.sub(r"[^a-z0-9]", "", t["name"].lower())[:12] or "test"
    print(f"Each team: captain + {extra} players (roster limit {max_roster}, minimum {rules.get('minPlayers', '?')})")

    password = test_password()
    import random
    rng = random.Random(prefix)  # same "random" names every run, so re-runs skip what's already registered
    teams_pool = [f"{a} {b}" for a in TEAM_PLACES for b in TEAM_MASCOTS]
    rng.shuffle(teams_pool)
    used_people = set()

    def person():
        while True:
            n = f"{rng.choice(FIRST_NAMES)} {rng.choice(LAST_NAMES)}"
            if n not in used_people:
                used_people.add(n)
                return n

    rows, reg_ids, failures = [], [], []
    for gi, (k, count) in enumerate(wanted.items()):
        g = groups[k]
        label = g["name"]
        letter = "S" if k == "senior" else chr(ord("A") + gi)  # short codes like S07, A07, B07
        print(f"\n{label}: {count} teams")
        for i in range(1, count + 1):
            email = f"{prefix}-{k}-{i:02d}@example.com"
            team = f"{label} Team {i:02d}"
            short = f"{letter}{i:02d}"
            captain = f"Captain {label} {i:02d}"
            names = [f"Player {p} {label} {i:02d}" for p in range(1, extra + 1)]
            jerseys = [1] + [p + 1 for p in range(1, extra + 1)]
            if args.random:
                team = teams_pool.pop()
                short = ("".join(w[0] for w in team.split()).upper() + f"{i}")[:3] if i < 10 else team[:3].upper()  # max 3 letters
                captain = person()
                names = [person() for _ in range(extra)]
                jerseys = rng.sample(range(0, 16 if extra < 16 else 100), extra + 1)  # 0-15, like real kits
            dob = dob_for(g)
            salt = sum(map(ord, prefix)) % 900 + 100  # different tournaments get different numbers
            phone = lambda p: f"9{salt}{gi}{i:02d}{p:03d}"  # unique 10-digit number per person
            try:
                token = sign_in(api, email, captain, password)
                mine = call(api, "GET", "/me/registrations", token=token)
                existing = next((r for r in mine if r["tournamentId"] == t["id"] and r.get("ageGroupName") == label), None)
                if existing:
                    reg = existing
                    note = "already registered"
                else:
                    reg = call(api, "POST", f"/tournaments/{t['id']}/registrations", {
                        "mode": "CREATE_TEAM", "teamName": team, "shortCode": short, "ageGroupId": g["id"],
                        "phone": phone(0), "dob": dob, "jerseyNo": jerseys[0],
                        "players": [{"name": names[p - 1], "phone": phone(p), "dob": dob, "jerseyNo": jerseys[p],
                                     "email": f"{prefix}-{k}-{i:02d}-p{p}@example.com"}
                                    for p in range(1, extra + 1)],
                    }, token=token)
                    note = "registered"
                reg_ids.append(reg["id"])
                rows.append([email, password, reg.get("teamName") or team, label, reg["status"]])
                print(f"  {i:02d}  {team:<22} {note} ({reg['status']})" + (f"  captain {captain}" if args.random else ""))
            except ApiError as e:
                failures.append(f"{team}: {e}")
                print(f"  {i:02d}  {team:<22} FAILED  {e}")

    with open(CSV_PATH, "w", newline="") as f:
        w = csv.writer(f)
        w.writerow(["email", "password", "team", "age group", "status"])
        w.writerows(rows)
    os.chmod(CSV_PATH, 0o600)

    if args.approve and reg_ids:
        print("\nApproving: sign in with your admin account (typed here, not saved).")
        admin_email = input("Admin email: ").strip()
        admin_pw = getpass.getpass("Admin password: ")
        token = call(api, "POST", "/auth/login", {"email": admin_email, "password": admin_pw})["accessToken"]
        approved = 0
        for rid in reg_ids:
            try:
                call(api, "POST", f"/admin/tournaments/{t['id']}/registrations/{rid}", {"approve": True}, token=token)
                approved += 1
            except ApiError as e:
                failures.append(f"approve {rid}: {e}")
        print(f"Approved {approved} of {len(reg_ids)} teams.")

    print(f"\nDone: {len(rows)} teams ready, {len(failures)} failed.")
    print(f"Test captains and their password: {CSV_PATH}")
    for line in failures[:10]:
        print("  -", line)
    sys.exit(1 if failures else 0)


if __name__ == "__main__":
    main()
