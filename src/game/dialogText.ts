import type { DialogKind } from './city';

// ---------------------------------------------------------------------------
// Dialoghi della città (advisor, eventi, disastri, regali): titolo, testo e
// pulsanti in inglese. Stanno qui, puri, per poterli provare con l'Impact
// Analysis nei test del motore.
// ---------------------------------------------------------------------------

export const DIALOG_TEXT: Record<DialogKind, { title: string; body: string; accept: string; reject?: string }> = {
  gift_arco: { title: 'A gift from the Foundation', body: 'The Foundation wants to donate the City Arch: a monument that will bring a big image boost. Do you accept?', accept: 'Accept the Arch', reject: 'Refuse' },
  gift_fusion: { title: 'S.C. 3000 Reactor', body: 'A benefactor offers the city a fusion reactor and 60,000 § for the works: nearly endless clean power. Do you accept? You choose where to place it.', accept: 'Accept the reactor', reject: 'Refuse' },
  gift_cash: { title: 'Donation', body: 'A generous citizen donates 10,000 § to the city.', accept: 'Accept', reject: 'Refuse' },
  disaster_fire: { title: 'Fire!', body: 'A fire broke out in the city: without firefighters it will spread.', accept: 'Close' },
  disaster_tornado: { title: 'Tornado!', body: 'A tornado hit the city.', accept: 'Close' },
  disaster_earthquake: { title: 'Earthquake!', body: 'An earthquake damaged some buildings.', accept: 'Close' },
  disaster_ufo: { title: 'UFO!', body: 'Strange visitors are flying over the city.', accept: 'Close' },
  disaster_meltdown: { title: 'Reactor meltdown!', body: 'A nuclear plant melted down: the area is contaminated.', accept: 'Close' },
  disaster_riot: { title: 'Riot in the city!', body: 'Citizens took to the streets: restore order with more services.', accept: 'Close' },
  advice: { title: 'Advisor advice', body: 'Residential taxes are very high: citizens are unhappy. Consider lowering them in the Budget.', accept: 'Got it' },
  news: { title: 'News', body: 'The city is the focus of regional attention.', accept: 'OK' },
  offer: { title: 'Regional offer', body: 'A 5,000 § grant to support city growth. Do you accept?', accept: 'Accept', reject: 'Refuse' },
  casino: { title: 'Proposal from outside the city', body: 'Investors want to open a casino: 15,000 § now, but more crime and lower land value; approval drops by 2. Do you accept?', accept: 'Accept casino', reject: 'Refuse' },
  prison: { title: 'Maximum security prison', body: 'The state offers 12,000 § to host a prison: funds now, but land value drops; approval drops by 2. Do you accept?', accept: 'Accept prison', reject: 'Refuse' },
  petition: { title: 'Citizens petition', body: 'Citizens ask to cut residential taxes by 20%. Do you accept? (approval +4, or -4 if you refuse)', accept: 'Accept petition', reject: 'Refuse' },
  garbage: { title: 'Garbage emergency', body: 'Trash is piling up: build a landfill or an incinerator to dispose of it.', accept: 'Got it' },
  deal_renegotiate: { title: 'Deal renegotiation', body: 'A neighboring city asks to renegotiate the deals: accepting pays 1,200 § and keeps the terms; refusing cancels the deals with a 1,500 § penalty.', accept: 'Renegotiate (+1,200 §)', reject: 'Cancel deals (−1,500 §)' },
  scenario_won: { title: 'Scenario complete!', body: 'You reached the scenario goal before the deadline: the reward has been paid into the treasury and the medal is yours.', accept: 'Close' },
  scenario_lost: { title: 'Scenario failed', body: 'The deadline passed before the goal was reached. Study the city, fix the weak services and try another scenario.', accept: 'Close' },
  deal_expired: { title: 'Business deal expired', body: 'A trade contract with a neighboring city has reached the end of its term. Open the Budget panel to sign a new deal.', accept: 'Close' },
  transport_strike: { title: 'Transit strike', body: 'The transportation budget is too low: buses, subways and trains are on strike and roads are wearing out faster. Raise the Transportation Budget in the Budget window.', accept: 'Close' },
  police_strike: { title: 'Police on strike', body: 'The police budget is below 20%: officers are on strike, police stations stop working and crime is rising. Raise the Police Budget (station radius and strength grow with it).', accept: 'Close' },
  fire_strike: { title: 'Firefighters on strike', body: 'The fire budget is below 20%: fire stations are closed and fires burn longer without anyone putting them out. Raise the Fire Budget in the Budget window.', accept: 'Close' },
  disaster_toxic: { title: 'Toxic cloud!', body: 'A toxic cloud is drifting over the city: it damages buildings and zones on its way. Dispatch the rescue teams or wait for it to blow over.', accept: 'Close' },
  disaster_whirlpool: { title: 'Whirlpool!', body: 'A huge whirlpool is churning the water: seaports and marinas near it are swallowed. Dispatch the rescue teams.', accept: 'Close' },
  disaster_locusts: { title: 'Plague of locusts!', body: 'Swarming locusts are eating the zoned land: call the crop dusters (3 per swarm, 1,200 § each) to protect the fields around the swarm.', accept: 'Close' },
  disaster_junk: { title: 'Space junk!', body: 'Debris falling from orbit smashed into the city and hit buildings and zones. Dispatch the police to keep the streets in order.', accept: 'Close' },
};

