// Run: node tests/calc.test.mjs
import assert from 'node:assert/strict';
import { positions, breakEven, whatIfBuy, whatIfSell, buyToReach, unrealized, parseCSV, rowsToTrades, toCSV } from '../js/calc.js';

const near = (a, b, msg) => assert.ok(Math.abs(a - b) < 1e-6, `${msg}: ${a} vs ${b}`);

// Buy 1 BTC at 100k, buy 1 at 60k, sell 1 at 90k. No fees.
const t = [
  { date: '2026-01-01', coin: 'btc', side: 'buy', qty: 1, price: 100000, fee: 0 },
  { date: '2026-02-01', coin: 'BTC', side: 'buy', qty: 1, price: 60000, fee: 0 },
  { date: '2026-03-01', coin: 'BTC', side: 'sell', qty: 1, price: 90000, fee: 0 },
];
const p = positions(t).BTC;
near(p.qty, 1, 'qty');
near(p.avgCost, 80000, 'avg cost');
near(p.realized, 10000, 'realized');
near(p.netInvested, 70000, 'net invested');
const be = breakEven(p);
near(be.costBreakEven, 80000, 'cost BE');
near(be.cashBreakEven, 70000, 'cash BE');

// Fees: buy 2 ETH at 1000 + 20 fee; 1% sell fee
const e = positions([{ date: '2026-01-01', coin: 'ETH', side: 'buy', qty: 2, price: 1000, fee: 20 }]).ETH;
near(breakEven(e, 0.01).cashBreakEven, 2020 / (2 * 0.99), 'BE with fees');

// What-if buy: buy 1 more BTC at 50k → net 120k over 2 coins → BE 60k
near(whatIfBuy(p, 1, 50000).cashBreakEven, 60000, 'what-if buy');
// What-if sell half at 80k → net 30k over 0.5 → 60k
near(whatIfSell(p, 0.5, 80000).cashBreakEven, 60000, 'what-if sell');
// Sell all at 70k → overall result 0
near(whatIfSell(p, 1, 70000).overallResult, 0, 'sell all at BE');

// Buy to reach target 60k at 50k: (70000 - 1*60000)/(60000-50000) = 1 coin
const r = buyToReach(p, 60000, 50000);
near(r.qty, 1, 'buy to reach qty');
near(whatIfBuy(p, r.qty, 50000).cashBreakEven, 60000, 'buy to reach round-trip');
// with fees round-trips too
const rf = buyToReach(p, 60000, 50000, 0.005);
near(whatIfBuy(p, rf.qty, 50000, 0.005).cashBreakEven, 60000, 'buy to reach with fees');
assert.ok(buyToReach(p, 40000, 50000).error, 'impossible target errors');
assert.equal(buyToReach(p, 75000, 50000).qty, 0, 'already below target');

// Unrealized at 75k: value 75k - cost 80k = -5k; total vs net 70k = +5k
const u = unrealized(p, 75000);
near(u.unrealized, -5000, 'unrealized');
near(u.total, 5000, 'total');

// Overselling warns and clamps
const o = positions([{ date: '2026-01-01', coin: 'SOL', side: 'buy', qty: 1, price: 10 }, { date: '2026-01-02', coin: 'SOL', side: 'sell', qty: 2, price: 10 }]).SOL;
assert.equal(o.qty, 0); assert.equal(o.warnings.length, 1);

// CSV round trip with quotes and alias headers
const csv = 'Date,Asset,Type,Amount,Price,Fee,Notes\n2026-01-05,btc,Buy,0.5,"100,000",10,"dip, bought"\n2026-01-06,eth,Sell,1,3000,0,\nbad,,,,,,\n';
const { trades, skipped } = rowsToTrades(parseCSV(csv));
assert.equal(trades.length, 2); assert.equal(skipped.length, 1);
assert.equal(trades[0].price, 100000); assert.equal(trades[0].notes, 'dip, bought');
assert.equal(rowsToTrades(parseCSV(toCSV(trades))).trades.length, 2);

console.log('All calc tests passed');

// Per-account positions combine, and owner shares scale
import { positionsByAccount, combine } from '../js/calc.js';
const multi = [
  { date: '2026-01-01', account: 'a', coin: 'BTC', side: 'buy', qty: 1, price: 100 },
  { date: '2026-01-02', account: 'b', coin: 'BTC', side: 'buy', qty: 1, price: 50 },
  { date: '2026-01-03', account: 'a', coin: 'BTC', side: 'sell', qty: 1, price: 80 }, // a realises -20
];
const by = positionsByAccount(multi);
const all = combine(by).BTC;
near(all.qty, 1, 'combined qty'); near(all.realized, -20, 'combined realized'); near(all.netInvested, 70, 'combined net');
near(breakEven(all).cashBreakEven, 70, 'combined BE');
const half = combine(by, a => a === 'b' ? 0.5 : 0).BTC;
near(half.qty, 0.5, 'half share qty'); near(breakEven(half).cashBreakEven, 50, 'share BE unchanged');
console.log('Account tests passed');
