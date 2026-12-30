import type { ReactNode } from 'react';
import { BackHeader } from '../components/ui';

/** /privacy — what HoopNation keeps and why. Linked from the sign-in page and from Google's sign-in screen. */
export default function PrivacyPage() {
  return (
    <div className="pb-10">
      <BackHeader title="Privacy" subtitle="What HoopNation keeps, and why" />
      <div className="mx-auto flex max-w-2xl flex-col gap-5 px-5 text-sm leading-relaxed">
        <Section title="What we keep">
          <ul className="list-disc space-y-1.5 pl-5">
            <li><b>Your account:</b> name, email and, if you add it, phone number. With email sign-in we keep your password scrambled (hashed), never as text.</li>
            <li><b>Sign in with Google:</b> we receive only your name and email address from Google. We don't get your Google password, contacts or anything else in your Google account.</li>
            <li><b>Team registrations:</b> the details a captain enters for each player: name, email, phone, date of birth (to check age groups), jersey number and position.</li>
            <li><b>Games:</b> scores, fouls, timeouts and, where the organiser turns player stats on, the points and fouls of each player.</li>
          </ul>
        </Section>
        <Section title="What others can see">
          <p>
            Tournaments, fixtures, live scores, standings, team names, player names, jersey numbers and player stats are public, so
            fans can follow along without an account. Emails, phone numbers and dates of birth are never shown publicly: only the team's
            captain and the tournament's organisers can see them.
          </p>
        </Section>
        <Section title="How we use it">
          <p>
            Only to run tournaments: registering teams, checking age groups, scoring games and showing results and stats. We don't sell
            your information, show ads or share it with anyone else.
          </p>
        </Section>
        <Section title="Where it's stored">
          <p>On our hosting and database providers' servers, sent over encrypted connections (HTTPS).</p>
        </Section>
        <Section title="Changing or deleting your information">
          <p>
            You can edit your name, phone and team details on your Profile page. Your email can't be changed because it's your sign-in.
            To have your account or a player removed, ask the tournament organiser or email{' '}
            <a className="font-semibold text-accent" href="mailto:v13verma@gmail.com">v13verma@gmail.com</a>.
          </p>
        </Section>
      </div>
    </div>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2">
      <h2 className="text-base font-extrabold">{title}</h2>
      <div className="text-muted [&_b]:text-ink">{children}</div>
    </section>
  );
}
