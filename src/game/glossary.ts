// ---------------------------------------------------------------------------
// Glossario, FAQ e domande degli advisor (WP-11, capp. 121-126 e 201-211):
// testi originali in inglese per la guida in gioco. Sono dati puri: il
// pannello Help li mostra con la ricerca e i test li verificano.
// ---------------------------------------------------------------------------

/** Voce del glossario: termine, riga breve e spiegazione. */
export interface GlossaryEntry {
  term: string;
  short: string;
  text: string;
}

/** Domanda strategica degli advisor (Advisor Q&A). */
export interface AdvisorQa {
  role: string;
  question: string;
  answer: string;
}

/** Domanda frequente con argomento per la ricerca. */
export interface FaqEntry {
  id: string;
  topic: string;
  question: string;
  answer: string;
}

/** Ruoli degli advisor (gli stessi nomi del pannello Advisors). */
export const ADVISOR_ROLES = ['Finance', 'Transport', 'Environment', 'Planning', 'Safety', 'Health & Education', 'Utilities'] as const;

/** Ricerca: testo ripulito e tagliato (40 caratteri), in minuscolo. */
export function cleanSearch(raw: unknown): string {
  return typeof raw === 'string' ? raw.trim().toLowerCase().slice(0, 40) : '';
}

export const GLOSSARY: GlossaryEntry[] = [
  { term: 'Simoleons (§)', short: 'The city currency', text: 'The money in the city treasury. Taxes, fees, deals and rewards add to it; upkeep, ordinances and loans take from it. Go below zero and the treasury pays interest and approval drops.' },
  { term: 'RCI demand', short: 'What the city wants to grow', text: 'Three bars for residential, commercial and industrial demand. High bars mean citizens want more land of that kind; negative bars mean there is too much of it.' },
  { term: 'Land value', short: 'How much a neighborhood is worth', text: 'Rises with parks, services, clean air and a strong downtown; falls with pollution, crime, noise and dumps. Taxes and building levels grow with it.' },
  { term: 'Aura', short: 'The charm of a neighborhood', text: 'A neighborhood score from parks, culture, services and clean streets. A high aura lifts land value and approval and unlocks the Charming City style of goals.' },
  { term: 'Desirability', short: 'Overall appeal of the city', text: 'One number that mixes land value, aura, clean air, low crime, education, garbage and services. High desirability brings new residents and businesses.' },
  { term: 'Approval', short: 'How the citizens judge the mayor', text: 'The mood of the city. It grows with services, education, health, cleanliness and low taxes and falls with crime, traffic, pollution, taxes and broken promises.' },
  { term: 'EQ (by age)', short: 'Education level of each age group', text: 'Education is tracked for young, adult and old citizens. Schools, libraries, colleges and universities raise it; a higher EQ raises life expectancy and approval.' },
  { term: 'Life expectancy', short: 'How long citizens live', text: 'Built from health services, clean air and water, low crime and education. It is shown in years and feeds the Health & Education advisor.' },
  { term: 'NIMBY', short: 'Not in my back yard', text: 'A neighborhood pushback: jails, dumps, incinerators and some industries lower the value of nearby homes when they are built too close.' },
  { term: 'Precinct', short: 'A police or fire district', text: 'Every station covers a district around it: radius, strength and response improve with the service budget. A budget below 20% puts the service on strike.' },
  { term: 'Flammability', short: 'How easily a tile catches fire', text: 'Forests, parks, zones and dumps burn more easily than sand or water. Fires spread to nearby flammable tiles and stop at bulldozed firebreaks.' },
  { term: 'Strike', short: 'A service stop-work', text: 'When the Police, Fire or Transportation budget is below 20%, that service stops working and approval falls until the budget is raised.' },
  { term: 'Ordinance', short: 'A city rule with a daily cost or income', text: 'Nineteen rules in the Budget (knob 13..31), all off when a city starts. Every ordinance has a daily cost or income and changes the city at full strength: 13 air pollution, 14 land value, 15 fire spread, 16 flammability, 17 parks, 18 waste, 19 tourism ads, 20 traffic, 21 university, 22 power plants, 23 awareness, 24 factory limits, 25 telecom jobs, 26 demand, 27 taxes, 28 green initiatives, 29 port freight, 30 air tourism and 31 growth.' },
  { term: 'Loan', short: 'Borrowed money with monthly payments', text: 'Up to three loans at a time. Each loan pays out at once and takes a monthly payment with interest for its term; the Budget shows the remaining months.' },
  { term: 'Business deal', short: 'An ongoing income from a project', text: 'A casino or a prison brings a daily fee into the treasury and adds business deals to the city, at the price of crime, land value or approval.' },
  { term: 'Neighbor deal', short: 'Power, water or garbage trade with a nearby city', text: 'Sell your surplus or buy what you lack. A deal needs the right connection at the border: a power line for power, a water pipe for water, a road or a port for garbage.' },
  { term: 'Special zone', short: 'A landfill, airport or seaport area', text: 'Drawn by dragging a rectangle of the minimum size. The landfill stores trash, the airport and the seaport need road access and link the region.' },
  { term: 'Causeway', short: 'A low bridge over water', text: 'A road, rail or highway deck laid on water from shore to shore with concrete piers. It costs more than plain land and older tiles need paint.' },
  { term: 'Suspension bridge', short: 'A long bridge with towers and cables', text: 'The long-span bridge for wide crossings: two towers, main cables and hangers over the deck. Built and drawn automatically when the crossing is long enough.' },
  { term: 'On-ramp', short: 'A slip road joining a highway', text: 'A ramp that connects a local road to a neighboring highway tile so cars can move between them. Ramps also let a road climb to a higher tile.' },
  { term: 'Subway', short: 'An underground rail line', text: 'Drawn with the Subway tool below ground. A Subway Station needs a rail tile next to it; Subway-to-Rail joins the underground line to a surface track.' },
  { term: 'Air and water pollution', short: 'Two separate pollution maps', text: 'Air pollution comes from factories, plants and traffic and spreads over nearby tiles. Water pollution comes from pumps on dirty water, industry and dumps; it needs a treatment plant.' },
  { term: 'Garbage', short: 'Trash stored in landfills', text: 'Citizens make trash every day. Landfills fill up and block the bulldozer; incinerators burn it for power with a little pollution; recycling lowers the load.' },
  { term: 'Blackout', short: 'Demand above power capacity', text: 'When power demand is higher than capacity the grid fails. After too many days the grid explodes; build plants and keep the maintenance paid.' },
  { term: 'Scenario', short: 'A timed challenge with a reward and a medal', text: 'A goal with a deadline: reach the target before the months run out to win the reward and the medal. Simple scenarios count one goal; scripted scenarios run commands.' },
  { term: 'Scenario script', short: 'Commands that run the scenario', text: 'Add Goals and Add Ranks run once at the start, Main runs every simulated day. Commands work with variables and conditions and can read city data, start disasters, show tickers and end the scenario.' },
  { term: 'Add Goals and Add Ranks', short: 'The startup scripts', text: 'Add Goals creates the checklist you see in the scenario panel and Add Ranks names the ranks you can earn. Both run a single time when the scenario begins.' },
  { term: 'Goal and goal checklist', short: 'The objectives of a scenario', text: 'Each goal has an id, a text and a target. Mark a goal done when its condition holds; when every goal is done the scenario can end with a reward.' },
  { term: 'News ticker', short: 'The scrolling line at the bottom', text: 'Orange is information, green is an advisor or petition, yellow is status or pause and red is an emergency you can click. Scenario scripts can post their own tickers in any color.' },
  { term: 'Rank', short: 'A title earned in a scenario', text: 'Ranks are added by Add Rank commands in Add Ranks and named in the results of the scenario.' },
  { term: 'Dialog text', short: 'The advisor window of a scenario', text: 'Make Dialog Text opens the window with your text and presenter. The presenter is the name on the window: an advisor or the petitioner.' },
  { term: 'Building Architect Plus', short: 'The building designer', text: 'Design your own building block by block on three planes and six levels, or as a simple tower: name, size, height, colors, cost, upkeep, jobs, power, water and pollution.' },
  { term: 'Peek-a-boo', short: 'Compare a replaced building with the original', text: 'While you look at a replaced building, Peek-a-boo shows the original for as long as you hold it, then puts your design back.' },
  { term: 'Exchange', short: 'The community hub for shared content', text: 'Publish a city, a scenario or a building with a name and a short description, search what other mayors shared and download it into your own game.' },
  { term: 'Share code', short: 'A text code for a scenario or a building', text: 'Copy the code and send it to another mayor; they paste it in the share box to import it. Scenarios with a script use M3K1-S2-, simple ones M3K1-S-, block buildings M3K1-B2-.' },
  { term: 'Terrain editor', short: 'Reshape the landscape before or inside the city', text: 'Raise, lower and level tiles, plant trees, dig ponds and choose a starter town before founding a city; inside the city the same tools cost money and are blocked by roads and buildings.' },
];

export const FAQ: FaqEntry[] = [
  { id: 'start', topic: 'Getting started', question: 'My city is not growing: what do I check first?', answer: 'Hover a zoned tile with Query: it needs power, water and a road connection. Check the RCI bars: if demand is low, lower taxes or add services, then zone land near existing roads.' },
  { id: 'power', topic: 'Utilities', question: 'How far do power and water reach?', answer: 'Power runs along a chain of buildings and wires up to five tiles; a power line lights a five-tile halo. Water reaches seven tiles through pipes from a tower, a pump or a desalinator on the coast.' },
  { id: 'traffic', topic: 'Transport', question: 'Traffic is gridlocked: what helps?', answer: 'Widen the main roads, add avenues and highways, and put bus stops and subway stations near busy zones. A higher Transportation budget slows road wear; below 20% the transit system strikes.' },
  { id: 'taxes', topic: 'Finance', question: 'Should I raise taxes to fix the budget?', answer: 'Small increases are fine, but residential taxes above 70% push citizens away and approval down. Check the Budget for ordinances, loans and neighbor deals before raising taxes.' },
  { id: 'garbage', topic: 'Environment', question: 'Trash is piling up: what do I do?', answer: 'Build a landfill for a quick fix (it fills up and blocks the bulldozer) and an incinerator or recycling center for the long run. Keep garbage below 60% to avoid the emergency.' },
  { id: 'pollution', topic: 'Environment', question: 'How do I lower pollution?', answer: 'Keep industry and power plants away from homes, plant parks and trees, use clean power and water treatment, and turn on the green ordinances in the Budget.' },
  { id: 'crime', topic: 'Safety', question: 'Crime is high: what works?', answer: 'Police stations cover a district whose strength grows with the Police budget; a jail keeps convicts off the streets (500 spots each). Keep the budget above 20% or the police strike.' },
  { id: 'fires', topic: 'Safety', question: 'A fire broke out: how do I stop it?', answer: 'Dispatch the fire brigade from the Emergency palette, or wait for fire stations in range. Bulldoze a firebreak around the flames: fires stop at empty tiles and do not burn historical buildings.' },
  { id: 'approval', topic: 'Health & Education', question: 'Approval is low: how do I raise it?', answer: 'Cut taxes a little, answer petitions, keep services funded, fight crime and pollution, and add parks, schools and health care. The Advisors panel shows the reasons in Q&A.' },
  { id: 'education', topic: 'Health & Education', question: 'Why does education matter?', answer: 'Education raises EQ for every age group, which lifts life expectancy, approval and land value. Schools, libraries, colleges and universities each cover a neighborhood.' },
  { id: 'landvalue', topic: 'Planning', question: 'How do I raise land value?', answer: 'Parks, plazas, clean industry, good services and a high aura lift it; jails, dumps, pollution and traffic lower it. Zone dense business and homes where land value is high.' },
  { id: 'loans', topic: 'Finance', question: 'When should I take a loan?', answer: 'A loan pays out at once and takes a fixed monthly payment with interest. Take it for a project that earns more than the payment, and keep an eye on the remaining months in the Budget.' },
  { id: 'scenario', topic: 'Scenarios', question: 'How do scripted scenarios work?', answer: 'Add Goals builds the checklist when the scenario starts, Main runs every day and can read city data, post tickers, start disasters and end the scenario with a reward. Try First Steps from the Scenario panel.' },
  { id: 'creator', topic: 'Scenarios', question: 'Can I build my own scenario?', answer: 'Yes: open Scenario Creator from the Scenario panel. Set the name and deadline in Overview, add commands from the templates in Script Editor, manage goals and tickers in Managers, then save it to the city library and start it.' },
  { id: 'architect', topic: 'Building Architect Plus', question: 'How do I put my design in the city?', answer: 'In Architect press Save, then Place to put the project on the map, or Replace from the Query window to swap an existing building of the same size.' },
  { id: 'exchange', topic: 'Exchange', question: 'What can I share on the Exchange?', answer: 'A city, a scenario or a building, with a name and a short description. Others can search it, download it into their game and you can remove it at any time.' },
  { id: 'tutorial', topic: 'Getting started', question: 'Can I replay the guided tutorial?', answer: 'Yes: open Help and press Start tutorial, or use the Tutorial button in the city tools. The tour walks through roads, zones, utilities, services, finances and disasters in eleven steps.' },
];

export const ADVISOR_QA: AdvisorQa[] = [
  { role: 'Finance', question: 'Where does the money come from?', answer: 'Taxes on residents, businesses and industry plus fees and deals. Land value raises the tax base, so parks and services pay for themselves over time.' },
  { role: 'Finance', question: 'Why is my treasury in the red?', answer: 'Open the Budget: look at the largest upkeep lines and the ordinances you turned on. Raising a tax a few points or ending an ordinance is faster than cutting a service.' },
  { role: 'Transport', question: 'Should I build roads or rail?', answer: 'Roads come first for every zone. Avenues and highways carry busy corridors and a subway station takes cars off the streets around its stops.' },
  { role: 'Transport', question: 'How do I slow road wear?', answer: 'Keep the Transportation budget healthy: road wear follows traffic volume and low maintenance. Repair budget also keeps transit out of a strike.' },
  { role: 'Environment', question: 'Dump, incinerator or recycling?', answer: 'A dump is cheap but fills up; an incinerator burns trash and makes power; recycling lowers the amount of trash at the source. Trash over 60% starts an emergency.' },
  { role: 'Environment', question: 'How do I clean the water?', answer: 'Build a water treatment plant near the shore so pollution does not reach pumps and residents. Keep industry away from the coastline and add water conservation rules.' },
  { role: 'Planning', question: 'Where should I zone next?', answer: 'Follow the RCI bars and the roads: zone homes near parks and services, business near busy roads and industry away from homes. Dense zones need high land value.' },
  { role: 'Planning', question: 'How do I make a downtown?', answer: 'Raise land value with parks, culture and services, then zone dense commercial along avenues and add transit so traffic does not choke it.' },
  { role: 'Safety', question: 'Police stations or a jail?', answer: 'Stations prevent crime in their district; a jail holds convicted criminals once they are caught. Keep the Police budget above 20% or officers stop working.' },
  { role: 'Safety', question: 'What about fires?', answer: 'Fire stations cover a district sized by the Fire budget. Keep forests and dumps away from homes, and bulldoze a firebreak around any blaze.' },
  { role: 'Health & Education', question: 'Which service helps approval most?', answer: 'Health care and education raise approval for every age group, and so do parks and clean air. Answer petitions and give a little tax relief when approval is low.' },
  { role: 'Health & Education', question: 'How do I raise life expectancy?', answer: 'Hospitals, clean air and water, low crime and a high EQ all add years. Watch the Health & Education numbers before and after a new hospital.' },
  { role: 'Utilities', question: 'Power short? What do I build?', answer: 'A power plant in range of the grid; coal and oil are cheap, gas is cleaner, wind, solar and fusion need the right year and land. Wires connect far away consumers.' },
  { role: 'Utilities', question: 'Why are buildings unwatered?', answer: 'Pipes reach seven tiles from a tower, a pump on fresh water or a desalinator on the sea, and the source needs power. Check the underground layer to find the gap.' },
];

/** Ricerca nel glossario (termine, riga breve o testo). Senza testo: tutte le voci. */
export function searchGlossary(raw: unknown): GlossaryEntry[] {
  const q = cleanSearch(raw);
  if (!q) return GLOSSARY.slice();
  return GLOSSARY.filter((e) => `${e.term} ${e.short} ${e.text}`.toLowerCase().includes(q));
}

/** Ricerca nelle FAQ (domanda, argomento o risposta). Senza testo: tutte le voci. */
export function searchFaq(raw: unknown): FaqEntry[] {
  const q = cleanSearch(raw);
  if (!q) return FAQ.slice();
  return FAQ.filter((e) => `${e.topic} ${e.question} ${e.answer}`.toLowerCase().includes(q));
}

/** Domande e risposte di un advisor (per il pannello Advisors). */
export function advisorQaFor(role: string): AdvisorQa[] {
  return ADVISOR_QA.filter((q) => q.role === role);
}

/** Vero se il ruolo è uno degli advisor del gioco. */
export function isAdvisorRole(role: string): boolean {
  return (ADVISOR_ROLES as readonly string[]).includes(role);
}
