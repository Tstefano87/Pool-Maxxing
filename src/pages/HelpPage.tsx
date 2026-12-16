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
      <PageHeader title="Help" sub="Troubleshooting & how-to guide" />
      <Section title="Page not syncing?">
        <p>If standings, picks or team changes aren't showing up, try these in order:</p>
        <ol>
          <li><b>Hard refresh</b> — Windows: Ctrl + Shift + R · Mac: Cmd + Shift + R · Android: ⋮ → Reload.</li>
          <li><b>Check the sync bar</b> — a red bar under the tabs means this device lost its connection. Refresh to reconnect.</li>
          <li><b>Log out and back in.</b></li>
          <li><b>Clear cached files</b> in your browser settings, then refresh.</li>
        </ol>
        <p className="text-sm text-gray-l">Your picks are saved in the cloud — clearing cached data won't lose anything.</p>
      </Section>
      <Section title="Safari on iPhone / iPad">
        <ol>
          <li><b>Close and reopen the tab</b> — tap the tabs icon, swipe this tab away, then open the app again.</li>
          <li><b>Force-quit Safari</b> from the app switcher and reopen it.</li>
          <li><b>Clear Safari cache</b> — Settings → Safari → Clear History and Website Data.</li>
          <li><b>Home Screen app</b> — force-quit it; if still stuck, delete it and re-add it from Safari's Share → Add to Home Screen.</li>
        </ol>
      </Section>
      <Section title="Draft">
        <ul>
          <li>The draft follows a snake order — round 1 goes first→last, round 2 goes last→first, and so on.</li>
          <li>When it's your turn, tap a player to claim them. If your timer runs out, the best-ranked available player is auto-picked.</li>
          <li>Swaps aren't available before or during the draft. After it locks, the admin may enable them.</li>
        </ul>
      </Section>
      <Section title="Standings & scoring">
        <ul>
          <li>Standings show scores once the tournament begins.</li>
          <li>Golfers who miss the cut get a penalty based on the worst score in the field for rounds 3 and 4 (marked with *).</li>
          <li>Wildcard golfers are shown in their category colour on your team and in the standings.</li>
          <li>Faded golfers aren't counting toward the team total (when only the best N scores count).</li>
          <li>Live scores update automatically every few minutes during the tournament.</li>
        </ul>
      </Section>
    </section>
  );
}
