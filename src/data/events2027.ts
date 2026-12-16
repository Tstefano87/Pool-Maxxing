// 2027 PGA TOUR season (FedExCup events, January through the TOUR Championship).
// Source: the PGA TOUR's schedule announcement of Aug 26, 2026, as listed on
// https://en.wikipedia.org/wiki/2027_PGA_Tour (pgatour.com blocks automated reads).
// Dates are Thursday round-1 starts. Courses aren't listed yet. Re-check against
// pgatour.com/schedule once the live-scoring API is connected; that feed should
// replace this list.

export type EventKind = 'major' | 'players' | 'signature' | 'playoff' | 'regular' | 'opposite' | 'team';
export type TourEvent = {
  id: string;
  name: string;
  /** Round 1, YYYY-MM-DD (local to the course). */
  start: string;
  /** State, or country outside the US. */
  where: string;
  kind: EventKind;
  note?: string;
  /** Official tournament logo (hotlinked; most from the event's Wikipedia infobox). */
  logo?: string;
};

export const EVENTS_2027: TourEvent[] = [
  { id: "2027-the-american-express", name: "The American Express", start: "2027-01-21", where: "CA", kind: "regular", logo: "https://thumb.wikimedia.org/wikipedia/commons/thumb/c/c7/The_American_Express_logo.png/250px-The_American_Express_logo.png" },
  { id: "2027-the-sentry", name: "The Sentry", start: "2027-01-27", where: "CA", kind: "regular", note: "Listed as ending Saturday, Jan 30; check the dates when the PGA Tour posts the field.", logo: "https://thumb.wikimedia.org/wikipedia/en/thumb/2/2e/The_Sentry_logo.png/250px-The_Sentry_logo.png" },
  { id: "2027-atandt-pebble-beach-pro-am", name: "AT&T Pebble Beach Pro-Am", start: "2027-02-04", where: "CA", kind: "signature", logo: "https://thumb.wikimedia.org/wikipedia/en/thumb/b/bc/AT%26T_Pebble_Beach_Pro-Am_logo.png/250px-AT%26T_Pebble_Beach_Pro-Am_logo.png" },
  { id: "2027-wm-phoenix-open", name: "WM Phoenix Open", start: "2027-02-11", where: "AZ", kind: "regular", logo: "https://thumb.wikimedia.org/wikipedia/en/thumb/6/60/Phoenix_Open_logo.svg/250px-Phoenix_Open_logo.svg.png" },
  { id: "2027-the-genesis-invitational", name: "The Genesis Invitational", start: "2027-02-18", where: "CA", kind: "signature", logo: "https://thumb.wikimedia.org/wikipedia/en/thumb/6/68/2nd_Genesis_Invitational_logo.png/250px-2nd_Genesis_Invitational_logo.png" },
  { id: "2027-cognizant-classic", name: "Cognizant Classic", start: "2027-02-25", where: "FL", kind: "regular", logo: "https://thumb.wikimedia.org/wikipedia/en/thumb/9/90/Cognizant_Classic_logo.png/250px-Cognizant_Classic_logo.png" },
  { id: "2027-cadillac-championship", name: "Cadillac Championship", start: "2027-03-04", where: "FL", kind: "signature", logo: "https://thumb.wikimedia.org/wikipedia/en/thumb/6/6d/Cadillac_Championship_pga_logo.png/330px-Cadillac_Championship_pga_logo.png" },
  { id: "2027-the-players-championship", name: "THE PLAYERS Championship", start: "2027-03-11", where: "FL", kind: "players", logo: "https://thumb.wikimedia.org/wikipedia/en/thumb/5/5d/ThePlayersChampionshipLogo.png/330px-ThePlayersChampionshipLogo.png" },
  { id: "2027-arnold-palmer-invitational", name: "Arnold Palmer Invitational", start: "2027-03-18", where: "FL", kind: "signature", logo: "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcRqGgQaTd1LaSfx7Yl7mi8GM6XM_EFEVubYQ5UprgJ6_A&s=10" },
  { id: "2027-texas-children-s-houston-open", name: "Texas Children's Houston Open", start: "2027-03-25", where: "TX", kind: "regular", logo: "https://thumb.wikimedia.org/wikipedia/en/thumb/5/58/Texas_Children%27s_Houston_Open_logo.png/250px-Texas_Children%27s_Houston_Open_logo.png" },
  { id: "2027-valero-texas-open", name: "Valero Texas Open", start: "2027-04-01", where: "TX", kind: "regular", logo: "https://upload.wikimedia.org/wikipedia/en/5/55/Valero_Texas_Open_logo.png" },
  { id: "2027-masters-tournament", name: "Masters Tournament", start: "2027-04-08", where: "GA", kind: "major", logo: "https://thumb.wikimedia.org/wikipedia/en/thumb/2/23/Masters_Logo.png/250px-Masters_Logo.png" },
  { id: "2027-rbc-heritage", name: "RBC Heritage", start: "2027-04-15", where: "SC", kind: "signature", logo: "https://thumb.wikimedia.org/wikipedia/en/thumb/6/6e/RBC_Heritage_logo.svg/250px-RBC_Heritage_logo.svg.png" },
  { id: "2027-zurich-classic-of-new-orleans", name: "Zurich Classic of New Orleans", start: "2027-04-22", where: "LA", kind: "team", logo: "https://thumb.wikimedia.org/wikipedia/en/thumb/8/8c/Zurich_Classic_of_New_Orleans_logo.png/250px-Zurich_Classic_of_New_Orleans_logo.png" },
  { id: "2027-the-cj-cup-byron-nelson", name: "THE CJ CUP Byron Nelson", start: "2027-04-29", where: "TX", kind: "regular", logo: "https://thumb.wikimedia.org/wikipedia/en/thumb/d/d3/The_Byron_Nelson.png/250px-The_Byron_Nelson.png" },
  { id: "2027-valspar-championship", name: "Valspar Championship", start: "2027-05-06", where: "FL", kind: "regular", logo: "https://thumb.wikimedia.org/wikipedia/en/thumb/d/d4/Valspar_Championship_logo.png/250px-Valspar_Championship_logo.png" },
  { id: "2027-truist-championship", name: "Truist Championship", start: "2027-05-13", where: "NC", kind: "signature", logo: "https://thumb.wikimedia.org/wikipedia/en/thumb/b/b1/Truist_Championship_logo.png/250px-Truist_Championship_logo.png" },
  { id: "2027-myrtle-beach-classic", name: "Myrtle Beach Classic", start: "2027-05-13", where: "SC", kind: "opposite", logo: "https://thumb.wikimedia.org/wikipedia/en/thumb/2/29/Myrtle_Beach_Classic_logo.png/250px-Myrtle_Beach_Classic_logo.png" },
  { id: "2027-pga-championship", name: "PGA Championship", start: "2027-05-20", where: "TX", kind: "major", logo: "https://upload.wikimedia.org/wikipedia/en/5/5d/PGA_Championship.png" },
  { id: "2027-charles-schwab-challenge", name: "Charles Schwab Challenge", start: "2027-05-27", where: "TX", kind: "regular", logo: "https://thumb.wikimedia.org/wikipedia/en/thumb/3/35/Charles_Schwab_Challenge_logo.png/250px-Charles_Schwab_Challenge_logo.png" },
  { id: "2027-the-memorial-tournament", name: "the Memorial Tournament", start: "2027-06-03", where: "OH", kind: "signature", logo: "https://thumb.wikimedia.org/wikipedia/en/thumb/b/bf/Memorial_Tournament_logo.svg/250px-Memorial_Tournament_logo.svg.png" },
  { id: "2027-rbc-canadian-open", name: "RBC Canadian Open", start: "2027-06-10", where: "Canada", kind: "regular", logo: "https://thumb.wikimedia.org/wikipedia/en/thumb/b/b9/Canadian_Open_logo.svg/250px-Canadian_Open_logo.svg.png" },
  { id: "2027-u-s-open", name: "U.S. Open", start: "2027-06-17", where: "CA", kind: "major", logo: "https://thumb.wikimedia.org/wikipedia/en/thumb/7/76/US_Open_%28Golf%29_Logo.png/250px-US_Open_%28Golf%29_Logo.png" },
  { id: "2027-travelers-championship", name: "Travelers Championship", start: "2027-06-24", where: "CT", kind: "signature", logo: "https://thumb.wikimedia.org/wikipedia/en/thumb/a/ab/Travelers_Championship_logo.png/250px-Travelers_Championship_logo.png" },
  { id: "2027-john-deere-classic", name: "John Deere Classic", start: "2027-07-01", where: "IL", kind: "regular", logo: "https://thumb.wikimedia.org/wikipedia/en/thumb/4/42/John_Deere_Classic_logo.png/250px-John_Deere_Classic_logo.png" },
  { id: "2027-genesis-scottish-open", name: "Genesis Scottish Open", start: "2027-07-08", where: "Scotland", kind: "regular", logo: "https://thumb.wikimedia.org/wikipedia/en/thumb/a/a9/Scottish_Open_%28golf%29_2nd_logo.png/330px-Scottish_Open_%28golf%29_2nd_logo.png" },
  { id: "2027-isco-championship", name: "ISCO Championship", start: "2027-07-08", where: "KY", kind: "opposite", logo: "https://thumb.wikimedia.org/wikipedia/commons/thumb/6/6e/ISCO_Championship.png/250px-ISCO_Championship.png" },
  { id: "2027-the-open-championship", name: "The Open Championship", start: "2027-07-15", where: "Scotland", kind: "major", logo: "https://thumb.wikimedia.org/wikipedia/en/thumb/d/d0/The_Open_Championship_logo.png/250px-The_Open_Championship_logo.png" },
  { id: "2027-corales-puntacana-championship", name: "Corales Puntacana Championship", start: "2027-07-15", where: "Dominican Republic", kind: "opposite", logo: "https://upload.wikimedia.org/wikipedia/en/c/c5/Corales_Puntacana_Resort_and_Club_Championship_logo.png" },
  { id: "2027-3m-open", name: "3M Open", start: "2027-07-22", where: "MN", kind: "regular", logo: "https://thumb.wikimedia.org/wikipedia/en/thumb/c/cd/3M_Open_logo.svg/250px-3M_Open_logo.svg.png" },
  { id: "2027-sompo-championship", name: "Sompo Championship", start: "2027-07-29", where: "CA", kind: "regular" },
  { id: "2027-go-by-raymond-james", name: "GO by Raymond James", start: "2027-08-05", where: "NC", kind: "regular", logo: "https://thumb.wikimedia.org/wikipedia/commons/thumb/a/a1/GO_by_Raymond_James.jpg/250px-GO_by_Raymond_James.jpg" },
  { id: "2027-fedex-st-jude-championship", name: "FedEx St. Jude Championship", start: "2027-08-12", where: "TN", kind: "playoff", logo: "https://thumb.wikimedia.org/wikipedia/commons/thumb/e/e2/FedEx_St._Jude_Championship_logo.png/250px-FedEx_St._Jude_Championship_logo.png" },
  { id: "2027-bmw-championship", name: "BMW Championship", start: "2027-08-19", where: "NJ", kind: "playoff", logo: "https://thumb.wikimedia.org/wikipedia/en/thumb/6/6c/BMW_Championship_%28PGA_Tour%29_logo.png/250px-BMW_Championship_%28PGA_Tour%29_logo.png" },
  { id: "2027-tour-championship", name: "TOUR Championship", start: "2027-08-26", where: "GA", kind: "playoff", logo: "https://thumb.wikimedia.org/wikipedia/en/thumb/8/8e/Tour_Championship_Logo.png/250px-Tour_Championship_Logo.png" },
];

export const KIND_LABEL: Record<EventKind, string> = {
  major: 'Major',
  players: 'Flagship',
  signature: 'Signature event',
  playoff: 'FedExCup Playoffs',
  regular: '',
  opposite: 'Opposite-field event',
  team: 'Team event',
};

/** Events whose round 1 hasn't started yet, soonest first. */
export function upcomingEvents(now = new Date(), events = EVENTS_2027): TourEvent[] {
  const today = now.toISOString().slice(0, 10);
  return events.filter((e) => e.start > today).sort((a, b) => a.start.localeCompare(b.start));
}

export const eventById = (id: string) => EVENTS_2027.find((e) => e.id === id) ?? null;
