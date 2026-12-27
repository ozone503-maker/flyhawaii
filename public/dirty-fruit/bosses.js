// Eden Roc's numbered side roads. Locals call them Road 1 to Road 26.
// Numbering checked against listings and the association (Road 2 Nene, Road 8 Ahi, Road 11 Painui)
// and Jessie (FlashTown on Road 17, Punahele). Road 1 as Maile Street is inferred from the order.
export const ROAD_NUMBERS = {
  1: 'Maile Street', 2: 'Nene Street', 3: 'Akala Street', 4: 'Moano Street', 5: 'Amakihi Street',
  6: 'Ulei Street', 7: 'Kolea Street', 8: 'Ahi Street', 9: 'Maliekai Street', 10: 'Noio Street',
  11: 'Painui Street', 12: 'Alani Street', 13: 'Menpachi Street', 14: 'Kaimana Street', 15: 'Paniola Street',
  16: 'Alapua Street', 17: 'Punahele Street', 18: 'Ohelo Street', 19: 'Naia Street', 20: 'Mahina Street',
  21: 'Pilo Street', 22: 'Ahiukau Street', 23: 'Kopaa Street', 24: 'Wailele Street', 25: 'Mikana Street',
  26: 'Punawai Avenue'
};
// Road bosses: who stands in the middle of each numbered road. Standing with the boss makes it
// friendly (cruise through) or unfriendly (get stopped, taxed or robbed). Change a crew id to reassign.
export const ROAD_BOSS = {
  1: 'tank', 2: 'dave', 3: 'vidu', 4: 'skippy', 5: 'buffbro', 6: 'dirtyblakk', 7: 'dinny', 8: 'maxwell',
  9: 'nonna', 10: 'ryan', 11: 'dia', 12: 'gavin', 13: 'ipo', 14: 'rich', 15: 'erv', 16: 'shockbot',
  17: 'jessie', 18: 'monkey', 19: 'jeff', 20: '4waze', 21: 'fonk', 22: 'jay', 23: 'pilot', 24: 'dirtyblakk',
  25: 'jessie', 26: 'mantis'
};
export const roadNumber = name => { for (const k in ROAD_NUMBERS) if (ROAD_NUMBERS[k] === name) return +k; return 0; };
// Six base vehicles, recolored per person. Seats are for goons (driver not counted).
export const VEHICLES = {
  pickup:  { name: 'Beater pickup', seats: 2 },
  jeep:    { name: 'Open Jeep',     seats: 3 },
  van:     { name: 'Box van',       seats: 6 },
  flatbed: { name: 'Flatbed',       seats: 4 },
  atv:     { name: 'ATV or scooter', seats: 0 },
  armored: { name: 'Armored truck', seats: 8 }
};
export const CARS = {
  jessie: { base: 'pickup', color: '#d8d4c8' },     ryan: { base: 'flatbed', color: '#3fa9f5' },    ipo: { base: 'atv', color: '#f472b6' },
  erv: { base: 'atv', color: '#84cc16' },           monkey: { base: 'atv', color: '#facc15' },     pilot: { base: 'van', color: '#7aa7ff' },
  mantis: { base: 'flatbed', color: '#a3e635' },    fonk: { base: 'jeep', color: '#e8493a' },     dia: { base: 'van', color: '#ef4444' },
  vidu: { base: 'pickup', color: '#22d3ee' },       jeff: { base: 'pickup', color: '#8bc34a' },    dave: { base: 'pickup', color: '#65a30d', trailer: true },
  skippy: { base: 'pickup', color: '#38bdf8', trailer: true }, dinny: { base: 'van', color: '#fb7185' }, rich: { base: 'jeep', color: '#e11d48' },
  nonna: { base: 'van', color: '#a855f7' },         tank: { base: 'armored', color: '#b45309' },   shockbot: { base: 'jeep', color: '#9ca3af' },
  buffbro: { base: 'pickup', color: '#60a5fa' },    gavin: { base: 'pickup', color: '#0ea5e9' },   jay: { base: 'jeep', color: '#14b8a6' },
  '4waze': { base: 'jeep', color: '#f97316' },      dirtyblakk: { base: 'van', color: '#2b2b2b' },   maxwell: { base: 'flatbed', color: '#f2c230' }
};
export const seatsFor = id => VEHICLES[CARS[id].base].seats;
