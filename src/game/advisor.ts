import type { City } from './city';
import type { CityStats } from './types';

/** Domanda RCI in percentuale (scala −0,4..1): «12 / 9 / 9». */
export function rciPercent(rci: [number, number, number]): string {
  return rci.map((v) => Math.round(v * 100)).join(' / ');
}

/** Meet · News Topics (WP-09): notizie brevi dell'advisor scelto. */
export function advisorTopics(role: string, s: CityStats, city: City): string[] {
  const out: string[] = [];
  switch (role) {
    case 'Finance':
      out.push(`Treasury ${Math.round(city.funds).toLocaleString('en-US')} § · income ${s.income} / expenses ${s.expenses} §/day`);
      if (city.funds < 0) out.push('Treasury in the red: raise taxes or cut services');
      if (s.income < s.expenses) out.push('Income does not cover expenses');
      if (city.knobs[0] > 70) out.push('Residential taxes are high');
      break;
    case 'Transport':
      out.push(`Traffic ${s.traffic}% · transit ${city.transitInfo().strike ? 'on strike' : 'running'}`);
      if (s.traffic > 70) out.push('Gridlock at rush hour');
      if (city.roadWear() < 0.9) out.push('Roads are wearing out');
      break;
    case 'Environment':
      out.push(`Air pollution ${s.pollution}% · water pollution ${s.waterPollution}% · garbage ${s.garbage}%`);
      if (s.garbage > 60) out.push('Garbage is piling up');
      if (s.waterPollution > 55) out.push('Water pollution is high');
      if (s.clean > 60) out.push('Clean industry leads the way');
      break;
    case 'Planning':
      out.push(`Land value ${s.landValue}% · RCI demand ${rciPercent(city.rci)}`);
      if (s.landValue < 35) out.push('Low land value: parks and services help');
      break;
    case 'Safety':
      out.push(`Crime ${s.crime}% · fires ${s.fires} · criminals in jail ${s.criminals}`);
      if (s.crime > 45) out.push('Crime is rising');
      if (city.fires.size > 0) out.push('Fires burning in the city');
      if (city.serviceStrike('police') || city.serviceStrike('fire')) out.push('Police or fire strike');
      break;
    case 'Health & Education':
      out.push(`Life expectancy ${s.lifeExpectancy} yrs · education ${s.education}% · approval ${s.approval}%`);
      if (s.approval < 45) out.push('Citizens are unhappy');
      if (s.education < 35) out.push('Schools and libraries raise education');
      break;
    default:
      out.push(`Power ${s.powered}% · water ${s.watered}%`);
      if (s.blackout) out.push('Blackout in progress');
      if (s.powered < 80) out.push('Power is short');
      if (s.watered < 80) out.push('Water is short');
      break;
  }
  return out;
}

/** Meet · Briefings (WP-09): testo dell'advisor con i numeri chiave. */
export function advisorBriefing(role: string, s: CityStats, city: City): string[] {
  const facts: Record<string, string> = {
    Finance: `Income ${s.income} §/day · expenses ${s.expenses} §/day · funds ${Math.round(city.funds).toLocaleString('en-US')} §.`,
    Transport: `Traffic ${s.traffic}% · road wear ${Math.round(city.roadWear() * 100)}% · transit ${city.transitInfo().strike ? 'on strike' : 'running'}.`,
    Environment: `Pollution ${s.pollution}% · water pollution ${s.waterPollution}% · garbage ${s.garbage}%.`,
    Planning: `Land value ${s.landValue}% · desirability ${s.desirability}% · RCI ${rciPercent(city.rci)}.`,
    Safety: `Crime ${s.crime}% · fires ${s.fires} · criminals in jail ${s.criminals}.`,
    'Health & Education': `Life expectancy ${s.lifeExpectancy} yrs · EQ ${s.eqYoung}/${s.eqAdult}/${s.eqOld} · approval ${s.approval}%.`,
  };
  return [advisorText(role, s, city), facts[role] ?? `Power ${s.powered}% · water ${s.watered}% · blackout ${s.blackout ? 'yes' : 'no'}.`];
}

/** Voce breve dell'advisor (WP-09): la domanda RCI forte parte da 0,6 (60%). */
export function advisorText(role: string, s: CityStats, city: City): string {
  switch (role) {
    case 'Finance':
      if (city.funds < 0) return 'We are in the red: raise taxes or cut services in the Budget.';
      if (s.income < s.expenses) return 'Income does not cover expenses: review taxes or ordinances.';
      if (city.knobs[0] > 70) return 'Residential taxes are high: citizens may leave.';
      return `Treasury of ${Math.round(city.funds).toLocaleString('en-US')} §: budget under control.`;
    case 'Transport':
      if (s.traffic > 70) return 'Traffic is gridlocked: add roads or a subway station.';
      if (s.traffic < 15) return 'Roads are flowing: the network holds up.';
      return `Traffic at ${s.traffic}%: watch the main junctions.`;
    case 'Environment':
      if (s.garbage > 60) return `Garbage at ${s.garbage}%: a landfill or incinerator is needed.`;
      if (s.waterPollution > 55) return `Water pollution at ${s.waterPollution}%: build a water treatment plant.`;
      if (s.pollution > 55) return 'Pollution is high: add parks and move industry.';
      return 'Air, water and garbage under control.';
    case 'Planning':
      if (s.landValue < 35) return 'Land value is low: parks, plazas and services will raise it.';
      if (city.rci[0] > 0.6) return 'Strong residential demand: zone new areas.';
      return `Land value at ${s.landValue}%: good planning.`;
    case 'Safety':
      if (city.serviceStrike('fire') || city.serviceStrike('police')) return 'The Police or Fire budget is below 20%: the service is on strike.';
      if (city.fires.size > 0) return `Fires burning on ${city.fires.size} tiles: dispatch the fire brigade or build fire stations.`;
      if (s.crime > 45) return 'Crime is rising: build police stations and a jail (criminals stay off the streets).';
      return `Crime at ${s.crime}%: the city is safe.`;
    case 'Health & Education':
      if (s.education < 35) return 'Education is low: schools, libraries and universities.';
      if (s.approval < 45) return 'Approval is low: listen to citizens and improve services.';
      return `Education ${s.education}%, approval ${s.approval}%.`;
    default:
      if (s.blackout) return 'Blackout: demand is above capacity, build more plants.';
      if (s.powered < 80) return `Power at ${s.powered}%: add plants and power lines.`;
      if (s.watered < 80) return `Water at ${s.watered}%: water towers and pipes.`;
      return `Power ${s.powered}% and water ${s.watered}%: networks efficient.`;
  }
}
