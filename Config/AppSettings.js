// What every new club starts with. The server's own settings (DATABASE_URL, OWNER_PIN and the rest)
// come from settings.txt or the host's environment variables: see server.js.

export const LAGOS = 3600e3; // Nigeria is UTC+1 all year
export const HOLD = 10 * 60e3; // how long an unpaid request keeps its tallies for the buyer
export const DEFAULTS = {
  club: 'My club', weekday: 6, price: 500, total: 100, side: 10, time: '12:30', maxBuy: 10, teams: [],
  bank: { bank: '', number: '', holder: '' },
  bills: [{ n: 'Referee', a: null }, { n: 'Water', a: null }, { n: 'Glucose', a: null }, { n: 'Jersey washing (proposed)', a: null }],
};
