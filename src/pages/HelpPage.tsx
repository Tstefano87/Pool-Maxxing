import { PageHeader } from '../components/AppShell';

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="card mb-4">
      <div className="card-hd"><h2>{title}</h2></div>
      <div className="space-y-2 p-4 text-[0.95rem] [&_li]:ml-5 [&_ol]:list-decimal [&_ol]:space-y-2 [&_ul]:list-disc [&_ul]:space-y-1">{children}</div>
    </div>
  );
}

export default function HelpPage() {
  return (
    <section className="max-w-3xl">
      <PageHeader title="Help" sub="Running a tournament and keeping score" />
      <Section title="Hosting a tournament">
        <ol>
          <li>Choose <b>New tournament</b>, find your course (near you or by name) and pick the tees. Check par and stroke index for each hole; smaller courses can have gaps.</li>
          <li>Pick private (golfers join with an access code) or public (anyone signed in can join and follow).</li>
          <li>Share the code or link from the <b>Manage</b> tab. Once golfers join, make groups and pick a scorer for each.</li>
          <li>On the day, <b>Start the round</b>. When everyone is in, <b>Make it final</b>. You can fix any card at any time.</li>
        </ol>
      </Section>
      <Section title="Keeping score">
        <ul>
          <li>Open the tournament and go to <b>Scorecard</b>. Tap the score for the hole; it moves to the next hole on its own.</li>
          <li>Your group's scorer can enter everyone's scores, and you can still enter your own. The last one saved counts.</li>
          <li>Enter your handicap index before you tee off if the tournament uses handicaps. Your course handicap is worked out from the tees' rating and slope.</li>
          <li>Scores save as you tap. If you lose signal they're kept on your phone and sent when you're back online.</li>
        </ul>
      </Section>
      <Section title="Formats">
        <ul>
          <li><b>Stroke play</b>: fewest strokes. With handicaps on, the leaderboard ranks by net score to par.</li>
          <li><b>Stableford</b>: per hole, 2 points for a net par, 1 more for each stroke under, 1 less for each over, never below 0. Most points wins.</li>
          <li><b>Match play</b>: head to head in each group (1st v 2nd, 3rd v 4th). The higher handicap gets the difference in strokes on the hardest holes.</li>
          <li><b>Best ball</b>: each group is a team and everyone plays their own ball. The best score, or best 2, on each hole counts, at 85% of each golfer's handicap. Teams can also play head to head (1st team v 2nd, 3rd v 4th).</li>
          <li><b>Scramble</b>: each group is a team with one card. Anyone in the team can enter its scores. The team handicap is 35/15% of its golfers' handicaps for 2, 30/20/10% for 3 and 25/20/15/10% for 4, lowest first.</li>
          <li><b>Skins</b>: up to 4 golfers. The lowest score on a hole, if nobody ties it, wins the skin. With carry-over on, a tied hole's skin rides on the next one.</li>
          <li><b>Ryder Cup</b>: two teams play matches over one or more sessions: singles, four-ball (90% handicaps), foursomes (half the pair's total) or scramble. A win scores 1 point and a halve ½. The host picks the teams and the matches in Manage. In four-ball, enter a score for both partners on every hole; if one picks up, enter a high score.</li>
        </ul>
      </Section>
      <Section title="Leaderboard not updating?">
        <ol>
          <li>Check your connection; the leaderboard updates on its own as soon as scores are saved.</li>
          <li>Refresh the page (on iPhone, close the tab and reopen it).</li>
          <li>Sign out and back in.</li>
        </ol>
      </Section>
    </section>
  );
}
