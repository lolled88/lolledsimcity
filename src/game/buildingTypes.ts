import type { BuildingKey, ZoneType } from './types';

export interface BuildingType {
  key: BuildingKey;
  label: string;
  short: string;
  category: 'zone' | 'power' | 'water' | 'civic' | 'transport' | 'utility' | 'gift';
  size: number; // 1 => 1x1, 2 => 2x2, 3 => 3x3, 4 => 4x4
  cost: number;
  upkeep: number;
  power: number; // consumo (negativo) o produzione (positivo)
  water: number; // consumo kC (negativo) o produzione (positivo)
  pollution: number; // emissione giornaliera (0..1)
  radius: number; // raggio di copertura in tile
  capacity?: number; // utenti serviti
  jobs?: number;
  needsWater?: boolean;
  color: string;
  accent: string;
  roof?: string;
  desc: string;
  landmark?: boolean;
}

const mk = (t: Partial<BuildingType> & Pick<BuildingType, 'key' | 'label' | 'category' | 'size' | 'cost' | 'desc'>): BuildingType => ({
  short: t.label.slice(0, 5).toUpperCase(),
  upkeep: 0,
  power: 0,
  water: 0,
  pollution: 0,
  radius: 0,
  color: '#888',
  accent: '#555',
  ...t,
});

export const BUILDINGS: Record<Exclude<BuildingKey, ZoneType>, BuildingType> = {
  coal: mk({ key: 'coal', label: 'Centrale a carbone', category: 'power', size: 3, cost: 4000, upkeep: 120, power: 1200, pollution: 0.75, radius: 96, color: '#6b5b4b', accent: '#2b2b2b', desc: 'Economica e affidabile, ma inquinante. Necessaria per far crescere la città.' }),
  gas: mk({ key: 'gas', label: 'Centrale a gas', category: 'power', size: 2, cost: 9000, upkeep: 260, power: 800, pollution: 0.3, radius: 96, color: '#7c8a96', accent: '#3d4a55', desc: 'Meno sporca del carbone, costo medio.' }),
  fusion: mk({ key: 'fusion', label: 'Fusione nucleare', category: 'power', size: 4, cost: 45000, upkeep: 900, power: 5000, pollution: 0, radius: 96, color: '#c9d6e3', accent: '#4a90d9', desc: 'Potenza enorme e pulita (il "regalo" tecnologico arrivato alla regione).' }),
  tower: mk({ key: 'tower', label: 'Torre di trasmissione', category: 'power', size: 1, cost: 120, upkeep: 2, power: 0, radius: 42, color: '#b9894b', accent: '#6d4b22', desc: 'Estende il raggio di copertura della rete elettrica.' }),
  water: mk({ key: 'water', label: 'Torre piezometrica', category: 'water', size: 1, cost: 250, upkeep: 8, water: 500, radius: 40, color: '#64b5f6', accent: '#1e6fa8', desc: 'Fornisce acqua; deve essere collegata alla rete.' }),
  pump: mk({ key: 'pump', label: 'Stazione di pompaggio', category: 'water', size: 2, cost: 1600, upkeep: 60, water: 2200, needsWater: false, radius: 54, color: '#90caf9', accent: '#0d47a1', desc: 'Enorme capacità idrica vicino a un fiume o al mare. Consuma energia.' }),
  police: mk({ key: 'police', label: 'Stazione di polizia', category: 'civic', size: 2, cost: 800, upkeep: 55, power: -12, water: -10, radius: 34, capacity: 400, color: '#5c6bc0', accent: '#283593', desc: 'Riduce il crimine e aumenta il valore del terreno.' }),
  fire: mk({ key: 'fire', label: 'Caserma dei pompieri', category: 'civic', size: 2, cost: 800, upkeep: 55, power: -12, water: -10, radius: 34, capacity: 400, color: '#ef5350', accent: '#b71c1c', desc: 'Previene e spegne gli incendi.' }),
  hospital: mk({ key: 'hospital', label: 'Ospedale', category: 'civic', size: 3, cost: 3500, upkeep: 160, power: -45, water: -35, radius: 46, capacity: 900, color: '#fafafa', accent: '#e53935', desc: 'Migliora la salute e l\'approvazione.' }),
  school: mk({ key: 'school', label: 'Scuola', category: 'civic', size: 2, cost: 1800, upkeep: 90, power: -20, water: -15, radius: 38, capacity: 700, color: '#fff176', accent: '#f9a825', desc: 'Forma la forza lavoro qualificata per gli uffici.' }),
  university: mk({ key: 'university', label: 'Università', category: 'civic', size: 4, cost: 12000, upkeep: 300, power: -70, water: -50, radius: 64, capacity: 2000, color: '#d7ccc8', accent: '#6d4c41', desc: 'Sblocca i grattacieli residenziali e grandi uffici.' }),
  park: mk({ key: 'park', label: 'Parco', category: 'civic', size: 2, cost: 400, upkeep: 12, radius: 18, color: '#81c784', accent: '#2e7d32', desc: 'Alza valore del terreno e approvazione.' }),
  landfill: mk({ key: 'landfill', label: 'Discarica', category: 'utility', size: 2, cost: 1500, upkeep: 80, pollution: 0.9, radius: 6, color: '#8d6e63', accent: '#4e342e', desc: 'Gestisce i rifiuti: senza discariche la spazzatura abbassa l\'approvazione.' }),
  seaport: mk({ key: 'seaport', label: 'Porto commerciale', category: 'transport', size: 3, cost: 6000, upkeep: 180, power: -20, jobs: 300, needsWater: false, pollution: 0.25, color: '#546e7a', accent: '#263238', desc: 'Merce per le fabbriche (deve stare sull\'acqua).' }),
  airport: mk({ key: 'airport', label: 'Aeroporto', category: 'transport', size: 4, cost: 15000, upkeep: 450, power: -40, jobs: 500, pollution: 0.5, color: '#b0bec5', accent: '#37474f', desc: 'Attira turismo e commercio, ma fa rumore.' }),
  rail: mk({ key: 'rail', label: 'Stazione ferroviaria', category: 'transport', size: 2, cost: 2200, upkeep: 70, power: -5, jobs: 120, color: '#a1887f', accent: '#3e2723', desc: 'Collega la città alla rete della regione: aumentano tutti i flussi.' }),
  subway: mk({ key: 'subway', label: 'Stazione metropolitana', category: 'transport', size: 2, cost: 3000, upkeep: 90, power: -10, jobs: 80, color: '#78909c', accent: '#212121', desc: 'Decongestiona il traffico: +capacità, -inquinamento da auto.' }),
  arco: mk({ key: 'arco', label: 'Arco della città', category: 'gift', size: 3, cost: 0, landmark: true, upkeep: 0, power: -30, water: -20, radius: 40, color: '#b0bec5', accent: '#607d8b', desc: 'Icona mediatica della città: grandi bonus di approvazione.' }),
  fusion_plant: mk({ key: 'fusion_plant', label: 'Reattore S.C. 3000', category: 'gift', size: 4, cost: 60000, upkeep: 0, power: 8000, pollution: 0, radius: 120, color: '#e1f5fe', accent: '#00b8d4', desc: 'Il regalo della fondazione: energia pulita quasi infinita.' }),
  wind: mk({ key: 'wind', label: 'Turbina eolica', category: 'power', size: 2, cost: 4500, upkeep: 45, power: 450, pollution: 0, radius: 60, color: '#d9e8f2', accent: '#5f8fae', desc: 'Energia pulita dal vento: economica e senza inquinamento.' }),
  solar: mk({ key: 'solar', label: 'Centrale solare', category: 'power', size: 3, cost: 11000, upkeep: 70, power: 700, pollution: 0, radius: 80, color: '#2f4f7a', accent: '#e8c85a', desc: 'Campi di pannelli fotovoltaici: energia pulita in abbondanza.' }),
  incinerator: mk({ key: 'incinerator', label: 'Termovalorizzatore', category: 'utility', size: 3, cost: 9000, upkeep: 190, power: 320, pollution: 0.35, radius: 60, color: '#8a7a6a', accent: '#c25a3a', desc: 'Brucia i rifiuti producendo energia, ma emette fumi.' }),
  stadium: mk({ key: 'stadium', label: 'Stadio', category: 'civic', size: 4, cost: 16000, upkeep: 320, power: -30, water: -25, jobs: 250, pollution: 0.1, radius: 80, color: '#c8ccd0', accent: '#3f8f5a', desc: 'Grande impianto sportivo: lavoro, turismo e approvazione.' }),
  cathedral: mk({ key: 'cathedral', label: 'Cattedrale', category: 'civic', size: 3, cost: 0, landmark: true, upkeep: 110, power: -10, water: -8, radius: 60, color: '#d9d0be', accent: '#7a6a56', desc: 'Monumento storico: alza il valore del terreno e l\'approvazione.' }),
  museum: mk({ key: 'museum', label: 'Museo', category: 'civic', size: 3, cost: 0, landmark: true, upkeep: 160, power: -18, water: -12, jobs: 90, radius: 48, color: '#e6dcc8', accent: '#8a5a3c', desc: 'Cultura e turismo: istruzione e approvazione.' }),
  theater: mk({ key: 'theater', label: 'Teatro', category: 'civic', size: 2, cost: 5200, upkeep: 130, power: -12, water: -8, jobs: 60, radius: 44, color: '#d8c9b0', accent: '#9a3a4e', desc: 'Spettacoli e intrattenimento: porta vita nel quartiere.' }),
  library: mk({ key: 'library', label: 'Biblioteca', category: 'civic', size: 2, cost: 2400, upkeep: 85, power: -10, water: -6, jobs: 30, radius: 38, color: '#e2d8c4', accent: '#3f6f8f', desc: 'Istruzione per tutti i cittadini.' }),
  plaza: mk({ key: 'plaza', label: 'Piazza con fontana', category: 'civic', size: 2, cost: 700, upkeep: 16, radius: 22, color: '#d6cab4', accent: '#5fa8d0', desc: 'Abitare urbano: alza valore del terreno e approvazione.' }),
  tv_tower: mk({ key: 'tv_tower', label: 'Torre televisiva', category: 'civic', size: 2, cost: 0, landmark: true, upkeep: 180, power: -25, water: -10, jobs: 70, radius: 70, color: '#c9d2dc', accent: '#d86a3a', desc: 'Landmark della città: visibilità, valore del terreno e approvazione.' }),
  nuclear: mk({ key: 'nuclear', label: 'Centrale nucleare', category: 'power', size: 4, cost: 20000, upkeep: 500, power: 2500, pollution: 0.18, radius: 96, color: '#b7bec6', accent: '#e0c85a', desc: 'Molta energia e poca CO₂, ma rischi di incidente e scorie.' }),
  oil: mk({ key: 'oil', label: 'Centrale a petrolio', category: 'power', size: 2, cost: 6500, upkeep: 210, power: 900, pollution: 0.5, radius: 96, color: '#6f7a86', accent: '#3f4852', desc: 'Più potente del carbone, ma cara e inquinante.' }),
  recycling: mk({ key: 'recycling', label: 'Centro di riciclaggio', category: 'utility', size: 2, cost: 2500, upkeep: 95, power: -8, water: -6, jobs: 40, radius: 40, color: '#3f8f6a', accent: '#2a6648', desc: 'Recupera parte dei rifiuti e riduce il carico su discariche e termovalorizzatori.' }),
  ferris: mk({ key: 'ferris', label: 'Ruota panoramica', category: 'gift', size: 3, cost: 0, landmark: true, upkeep: 140, power: -18, water: -8, jobs: 35, radius: 45, color: '#c9cdd2', accent: '#d86a5a', desc: 'Landmark originale: attrazione e turismo (max 10 landmark per città).' }),
  pyramid: mk({ key: 'pyramid', label: 'Piramide di cristallo', category: 'gift', size: 3, cost: 0, landmark: true, upkeep: 120, power: -12, water: -6, jobs: 25, radius: 40, color: '#bfe0e8', accent: '#7fb6c8', desc: 'Landmark originale: architettura di vetro, alza valore e approvazione.' }),
};

export const ZONE_TYPES: Record<ZoneType, BuildingType> = {
  r: mk({ key: 'r', label: 'Residenziale', short: 'R', category: 'zone', size: 1, cost: 10, color: '#8dd35f', accent: '#4e9a2a', desc: 'Dove vive la gente. Vicino a lavori, negozi e servizi cresce di livello.' }),
  c: mk({ key: 'c', label: 'Commerciale', short: 'C', category: 'zone', size: 1, cost: 10, color: '#6fb8e3', accent: '#2a7fb8', desc: 'Negozi e uffici. Vende ai residenti e fonde un sacco di posti di lavoro.' }),
  i: mk({ key: 'i', label: 'Industriale', short: 'I', category: 'zone', size: 1, cost: 10, color: '#e6c84a', accent: '#a88312', desc: 'Fabbriche e magazzini. Lavori abbondanti ma inquinamento e traffico pesante.' }),
};

export function buildingType(key: BuildingKey): BuildingType {
  if (key === 'r' || key === 'c' || key === 'i') return ZONE_TYPES[key];
  return BUILDINGS[key];
}
