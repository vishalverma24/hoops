#!/usr/bin/env python3
"""
Register three named test teams in Playnation Ball League · Senior Boys (test server), the way real captains would. The first name in each team is the
captain: they sign up, sign in and register the team with the other three as players. Teams stay PENDING for the
Admin to approve.

    python3 scripts/register_named_teams.py

Every player gets their own email (<name>.<prefix>@example.com) and 10-digit phone, and a random jersey number from 0 to 15
that's unique in their team. Emails, phones and jerseys come from the names, so running it again gives the same data, and
teams already registered are skipped.
The captains' shared password is in ~/.hoops-test-password (the same one seed_test_teams.py uses); their emails are
saved to ~/hoops-named-captains.csv. Only standard-library Python, no installs.
"""
import argparse
import csv
import hashlib
import os
import random
import re
import sys

from seed_test_teams import ApiError, call, dob_for, sign_in, test_password

TEST_API = "https://hoops-api-test.onrender.com/api/v1"
CSV_PATH = os.path.expanduser("~/hoops-named-captains.csv")

# Captain first, then the players.
TEAMS = [
    ["Ashish", "Shivam", "Pawan", "Deepak"],
    ["Harish", "Himanshu", "Akash", "Naresh"],
    ["Viru", "Udit", "Abhinav", "Avdesh"],
]


def phone_for(name, prefix):
    """A stable, unique-looking 10-digit mobile number for this person (starts with 9)."""
    digits = int(hashlib.sha256(f"{prefix}:{name}".lower().encode()).hexdigest(), 16) % 10**9
    return f"9{digits:09d}"


def email_for(name, prefix):
    return f"{name.lower()}.{prefix}@example.com"


def jerseys_for(team):
    """Random jersey numbers 0-15, different for each player in the team (same every run)."""
    return random.Random("|".join(team)).sample(range(0, 16), len(team))


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--api", default=os.environ.get("HOOPS_API", TEST_API), help="default: the TEST server")
    ap.add_argument("--tournament", default="Playnation Ball League", help="default: Playnation Ball League")
    ap.add_argument("--category", default="Senior Boys", help="default: Senior Boys")
    ap.add_argument("--prefix", default="hoops", help="middle part of the emails (default: hoops -> ashish.hoops@example.com)")
    args = ap.parse_args()
    api = args.api.rstrip("/")
    prefix = re.sub(r"[^a-z0-9]", "", args.prefix.lower()) or "hoops"

    print(f"Connecting to {api} (the first call can take a minute while Render wakes up)...")
    tournaments = call(api, "GET", "/public/tournaments")
    t = next((x for x in tournaments if x["name"].strip().lower() == args.tournament.strip().lower()), None)
    if not t:
        sys.exit(f"No published tournament called '{args.tournament}'. Found: {', '.join(x['name'] for x in tournaments)}")
    if not t["registrationOpen"]:
        sys.exit(f"Registration for {t['name']} is closed. Reopen it on the admin page, then run this again.")

    groups = t.get("ageGroups") or []
    group = None
    if groups:
        if args.category:
            group = next((g for g in groups if g["name"].strip().lower() == args.category.strip().lower()), None)
            if not group:
                sys.exit(f"No category '{args.category}'. {t['name']} has: {', '.join(g['name'] for g in groups)}")
        elif len(groups) == 1:
            group = groups[0]
        else:
            sys.exit(f"Pick a category with --category. {t['name']} has: {', '.join(g['name'] for g in groups)}")
        if group.get("registrationOpen") is False:
            sys.exit(f"Registration for {group['name']} is closed. Reopen it on the admin page, then run this again.")

    max_roster = int((t.get("rules") or {}).get("maxPlayers") or 12)
    label = group["name"] if group else t["name"]
    print(f"Tournament: {t['name']} · {label} · up to {max_roster} players per team")
    if max_roster < 4:
        print(f"  ! Rosters are limited to {max_roster}: only the first {max_roster} names of each team will be added.")

    password = test_password()
    dob = dob_for(group or {})
    rows, failures = [], []
    for team in TEAMS:
        captain, players = team[0], team[1:max_roster]
        jerseys = jerseys_for(team)
        team_name = f"Team {captain}"
        short = captain[:3].upper()
        email = email_for(captain, prefix)
        try:
            token = sign_in(api, email, captain, password)
            mine = call(api, "GET", "/me/registrations", token=token)
            existing = next((r for r in mine if r["tournamentId"] == t["id"]
                             and (not group or r.get("ageGroupName") == group["name"])), None)
            if existing:
                reg, note = existing, "already registered"
            else:
                body = {
                    "mode": "CREATE_TEAM", "teamName": team_name, "shortCode": short,
                    "phone": phone_for(captain, prefix), "dob": dob, "jerseyNo": jerseys[0],
                    "players": [{"name": p, "email": email_for(p, prefix), "phone": phone_for(p, prefix), "dob": dob,
                                 "jerseyNo": jerseys[i + 1]} for i, p in enumerate(players)],
                }
                if group:
                    body["ageGroupId"] = group["id"]
                reg = call(api, "POST", f"/tournaments/{t['id']}/registrations", body, token=token)
                note = "registered"
            print(f"\n{team_name} ({short}) · {note} · {reg['status']}")
            for i, name in enumerate([captain] + players):
                role = "captain" if i == 0 else "player "
                print(f"   #{jerseys[i]:<3} {name:<10} {role}  {email_for(name, prefix):<28} {phone_for(name, prefix)}")
            rows.append([email, team_name, label, reg["status"]])
        except ApiError as e:
            failures.append(f"{team_name}: {e}")
            print(f"\n{team_name}: FAILED  {e}")

    with open(CSV_PATH, "w", newline="") as f:
        w = csv.writer(f)
        w.writerow(["captain email", "team", "category", "status"])
        w.writerows(rows)

    print(f"\nDone: {len(rows)} of {len(TEAMS)} teams registered, waiting for Admin approval.")
    print(f"Captains sign in with their email and the password in {os.path.expanduser('~/.hoops-test-password')}; list saved to {CSV_PATH}.")
    for line in failures:
        print("  " + line)
    if failures:
        sys.exit(1)


if __name__ == "__main__":
    main()
