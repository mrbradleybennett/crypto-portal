// Portfolio maths for the crypto portal. Pure functions, no Firebase, so they
// can be tested with `node tests/calc.test.mjs`.
//
// Method: average cost. Fees on buys are added to the cost; fees on sells come
// off the proceeds. "Net invested" is cash still in the coin: everything spent
// buying it minus everything received selling it.

const EPS = 1e-12;

/** Sort trades oldest first (by date, then createdAt). */
export function sortTrades(trades) {
  return [...trades].sort((a, b) =>
    String(a.ts || a.date).localeCompare(String(b.ts || b.date)) || (a.createdAt || 0) - (b.createdAt || 0));
}

/**
 * Work out each coin's position from its trades.
 * trade: {coin, side:'buy'|'sell', qty, price, fee}
 * Returns {COIN: {coin, qty, cost, avgCost, invested, received, netInvested, realized, fees, trades, warnings}}
 */
export function positions(trades) {
  const out = {};
  for (const t of sortTrades(trades)) {
    const coin = String(t.coin || '').toUpperCase();
    if (!coin) continue;
    const p = out[coin] ||= { coin, coinId: t.coinId || '', qty: 0, cost: 0, invested: 0, received: 0, realized: 0, fees: 0, trades: 0, warnings: [], realizedByFY: {} };
    if (t.coinId && !p.coinId) p.coinId = t.coinId;
    const q = Number(t.qty) || 0, px = Number(t.price) || 0, fee = Number(t.fee) || 0;
    p.trades++; p.fees += fee;
    if (t.side === 'sell') {
      let sellQty = q;
      if (sellQty > p.qty + EPS) {
        // Exchanges round amounts; ignore shortfalls under 0.5% of the sale.
        if (sellQty - p.qty > Math.max(1e-8, sellQty * 0.005)) p.warnings.push(`Sold ${q} ${coin} on ${t.date} but only held ${round(p.qty, 8)}`);
        sellQty = p.qty;
      }
      const avg = p.qty > EPS ? p.cost / p.qty : 0;
      const costOfSold = avg * sellQty;
      const proceeds = q * px - fee;
      p.cost -= costOfSold;
      p.qty -= sellQty;
      p.received += proceeds;
      p.realized += proceeds - costOfSold;
      const fy = financialYear(t.date);
      p.realizedByFY[fy] = (p.realizedByFY[fy] || 0) + proceeds - costOfSold;
      if (p.qty < EPS) { p.qty = 0; p.cost = 0; }
    } else {
      p.qty += q;
      p.cost += q * px + fee;
      p.invested += q * px + fee;
    }
  }
  for (const p of Object.values(out)) {
    p.avgCost = p.qty > EPS ? p.cost / p.qty : 0;
    p.netInvested = p.invested - p.received;
  }
  return out;
}

/** Australian financial year label for a YYYY-MM-DD date, e.g. 2026-03-01 -> "FY26" (1 Jul 2025 – 30 Jun 2026). */
export function financialYear(date) {
  const [y, m] = String(date).split('-').map(Number);
  return 'FY' + String((m >= 7 ? y + 1 : y) % 100).padStart(2, '0');
}

/** Positions worked out separately for each account: {accountId: positions(...)} */
export function positionsByAccount(trades) {
  const groups = {};
  for (const t of trades) (groups[t.account || ''] ||= []).push(t);
  return Object.fromEntries(Object.entries(groups).map(([a, ts]) => [a, positions(ts)]));
}

/**
 * Add per-account positions together, each scaled by weight(accountId) (0..1).
 * Each account keeps its own average cost; the combined position is their sum.
 */
export function combine(byAccount, weight = () => 1) {
  const out = {};
  for (const [acct, posMap] of Object.entries(byAccount)) {
    const w = weight(acct);
    if (!w) continue;
    for (const p of Object.values(posMap)) {
      const c = out[p.coin] ||= { coin: p.coin, coinId: p.coinId, qty: 0, cost: 0, invested: 0, received: 0, realized: 0, fees: 0, netInvested: 0, trades: 0, warnings: [], accounts: {}, realizedByFY: {} };
      for (const [fy, v] of Object.entries(p.realizedByFY || {})) c.realizedByFY[fy] = (c.realizedByFY[fy] || 0) + v * w;
      if (!c.coinId) c.coinId = p.coinId;
      for (const k of ['qty', 'cost', 'invested', 'received', 'realized', 'fees', 'netInvested']) c[k] += p[k] * w;
      c.trades += p.trades;
      c.warnings.push(...p.warnings);
      if (p.qty > 0) c.accounts[acct] = p.qty * w;
    }
  }
  for (const c of Object.values(out)) c.avgCost = c.qty > EPS ? c.cost / c.qty : 0;
  return out;
}

/**
 * Break-even prices for a position, given the fee you'd pay to sell (e.g. 0.01 for 1%).
 * - costBreakEven: sell price where the coins you still hold return what they cost you (average cost).
 * - cashBreakEven: sell price where you get back ALL the cash you've put into this coin,
 *   counting money already taken out by earlier sells. 0 means you're already ahead
 *   (you've taken out more than you put in).
 */
export function breakEven(p, sellFeeRate = 0) {
  const k = 1 - (Number(sellFeeRate) || 0);
  if (!p || p.qty <= EPS || k <= 0) return { costBreakEven: null, cashBreakEven: null };
  return {
    costBreakEven: p.cost / (p.qty * k),
    cashBreakEven: p.netInvested <= 0 ? 0 : p.netInvested / (p.qty * k),
  };
}

/** % move needed from `price` to reach `target` (e.g. 0.25 = +25%). */
export function moveNeeded(price, target) {
  if (!(price > 0) || target == null) return null;
  return target / price - 1;
}

/** What if we buy `qty` more at `price`, paying `feeRate` on the buy. */
export function whatIfBuy(p, qty, price, feeRate = 0, sellFeeRate = feeRate) {
  const q = Number(qty) || 0, px = Number(price) || 0, f = Number(feeRate) || 0;
  const spend = q * px * (1 + f);
  const np = { ...p, qty: p.qty + q, cost: p.cost + spend, netInvested: p.netInvested + spend };
  np.avgCost = np.qty > EPS ? np.cost / np.qty : 0;
  return { spend, position: np, ...breakEven(np, sellFeeRate) };
}

/** What if we sell `qty` at `price`, paying `feeRate` on the sell. */
export function whatIfSell(p, qty, price, feeRate = 0) {
  const f = Number(feeRate) || 0;
  const q = Math.min(Number(qty) || 0, p.qty);
  const px = Number(price) || 0;
  const proceeds = q * px * (1 - f);
  const avg = p.qty > EPS ? p.cost / p.qty : 0;
  const costOfSold = avg * q;
  const np = { ...p, qty: p.qty - q, cost: p.cost - costOfSold, netInvested: p.netInvested - proceeds };
  if (np.qty < EPS) { np.qty = 0; np.cost = 0; }
  np.avgCost = np.qty > EPS ? np.cost / np.qty : 0;
  return {
    proceeds,
    realizedOnSale: proceeds - costOfSold,
    // After selling everything, what's left is your overall profit (+) or loss (-) on the coin.
    overallResult: np.qty === 0 ? -np.netInvested : null,
    position: np,
    ...breakEven(np, f),
  };
}

/**
 * How many coins to buy at `price` so the cash break-even comes down to `target`.
 * Returns {qty, spend} or {error}.
 */
export function buyToReach(p, target, price, feeRate = 0, sellFeeRate = feeRate) {
  const T = Number(target), P = Number(price), f = Number(feeRate) || 0, k = 1 - (Number(sellFeeRate) || 0);
  if (!(T > 0) || !(P > 0)) return { error: 'Enter a target and a buy price above zero.' };
  const now = breakEven(p, sellFeeRate).cashBreakEven;
  if (now != null && now <= T) return { qty: 0, spend: 0, note: 'Your break-even is already at or below that target.' };
  const per = P * (1 + f);          // cash per coin bought
  const denom = T * k - per;        // each new coin must be bought below the target (after fees)
  if (denom <= 0) return { error: `You can't get the break-even down to ${T} by buying at ${P}: the buy price (with fees) has to be below the target.` };
  const qty = (p.netInvested - p.qty * T * k) / denom;
  return { qty, spend: qty * per };
}

/** Profit or loss if everything were sold now at `price` (after the sell fee). */
export function unrealized(p, price, sellFeeRate = 0) {
  if (!(price > 0) || !p.qty) return { value: 0, unrealized: 0, total: p.realized };
  const value = p.qty * price * (1 - (Number(sellFeeRate) || 0));
  return { value, unrealized: value - p.cost, total: value - p.netInvested };
}

export function round(n, dp = 2) { const m = 10 ** dp; return Math.round(n * m) / m; }

/** Parse CSV text into rows of objects keyed by lower-case header. Handles quotes. */
export function parseCSV(text) {
  const rows = []; let row = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') q = false;
      else cell += c;
    } else if (c === '"') q = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(cell); cell = '';
      if (row.some(v => v.trim() !== '')) rows.push(row);
      row = [];
    } else cell += c;
  }
  row.push(cell); if (row.some(v => v.trim() !== '')) rows.push(row);
  if (!rows.length) return [];
  const head = rows[0].map(h => h.trim().toLowerCase());
  return rows.slice(1).map(r => Object.fromEntries(head.map((h, i) => [h, (r[i] ?? '').trim()])));
}

const ALIASES = {
  date: ['date', 'time', 'datetime', 'date (utc)', 'timestamp', 'trade date'],
  coin: ['coin', 'asset', 'symbol', 'currency', 'crypto', 'base', 'token'],
  side: ['side', 'type', 'action', 'direction', 'buy/sell', 'transaction type'],
  qty: ['qty', 'quantity', 'amount', 'units', 'volume', 'size'],
  price: ['price', 'unit price', 'rate', 'price per coin', 'price (aud)'],
  fee: ['fee', 'fees', 'commission', 'fee (aud)'],
  total: ['total', 'value', 'total (aud)', 'cost'],
  notes: ['notes', 'note', 'memo', 'description'],
  exchange: ['exchange', 'platform', 'venue'],
  account: ['account'],
};

/**
 * CoinSpot order history export: Transaction Date (DD/MM/YYYY hh:mm AM), Type, Market (BTC/AUD),
 * Amount, Rate ex. fee, Fee AUD (inc GST), Total AUD, Total (inc GST).
 * Coin-to-coin trades (e.g. XRP/BTC) become a sell of the first coin and a buy of the second,
 * both valued in AUD using CoinSpot's Total AUD.
 */
export function isCoinSpot(rows) { return rows.length && 'market' in rows[0] && 'rate ex. fee' in rows[0] && 'total aud' in rows[0]; }
function coinSpotDate(s) {
  const m = String(s).match(/(\d{1,2})\/(\d{1,2})\/(\d{4})\s+(\d{1,2}):(\d{2})\s*(AM|PM)?/i);
  if (!m) return null;
  let h = +m[4] % 12; if (/pm/i.test(m[6] || '')) h += 12;
  const pad = n => String(n).padStart(2, '0');
  const date = `${m[3]}-${pad(m[2])}-${pad(m[1])}`;
  return { date, ts: `${date}T${pad(h)}:${m[5]}` };
}
export function coinSpotToTrades(rows) {
  const trades = [], skipped = [];
  const num = s => Number(String(s).replace(/[^0-9.\-eE]/g, ''));
  rows.forEach((r, i) => {
    const d = coinSpotDate(r['transaction date']);
    const side = /sell/i.test(r.type) ? 'sell' : /buy/i.test(r.type) ? 'buy' : '';
    const [base, quote] = String(r.market).toUpperCase().split('/');
    const qty = num(r.amount), feeAud = num(r['fee aud (inc gst)']) || 0, totalAud = num(r['total aud']);
    if (!d || !side || !base || !quote || !(qty > 0) || !(totalAud > 0)) { skipped.push({ line: i + 2, reason: 'unreadable row' }); return; }
    const common = { date: d.date, ts: d.ts, exchange: 'CoinSpot' };
    if (quote === 'AUD') {
      trades.push({ ...common, coin: base, side, qty, price: num(r['rate ex. fee']), fee: feeAud, notes: '' });
      return;
    }
    // Coin-to-coin: value both legs in AUD. Sell: Total AUD is the net received; Buy: Total AUD is the cost.
    const otherQty = num(r['total (inc gst)']);
    const gross = side === 'sell' ? totalAud + feeAud : totalAud - feeAud;
    const note = `Swap ${r.market} on CoinSpot`;
    trades.push({ ...common, coin: base, side, qty, price: gross / qty, fee: feeAud, notes: note });
    if (otherQty > 0) trades.push({ ...common, ts: d.ts + ':01', coin: quote, side: side === 'sell' ? 'buy' : 'sell', qty: otherQty, price: totalAud / otherQty, fee: 0, notes: note });
  });
  return { trades, skipped };
}

/** Turn CSV rows into trades. Returns {trades, skipped:[{line, reason}]} */
export function rowsToTrades(rows) {
  if (isCoinSpot(rows)) return coinSpotToTrades(rows);
  const trades = [], skipped = [];
  const pick = (r, key) => { for (const a of ALIASES[key]) if (r[a] != null && r[a] !== '') return r[a]; return ''; };
  const num = s => Number(String(s).replace(/[^0-9.\-eE]/g, ''));
  rows.forEach((r, i) => {
    const sideRaw = pick(r, 'side').toLowerCase();
    const side = /sell|sold|disposal/.test(sideRaw) ? 'sell' : /buy|bought|purchase/.test(sideRaw) ? 'buy' : '';
    const coin = pick(r, 'coin').toUpperCase().replace(/[^A-Z0-9]/g, '');
    const qty = Math.abs(num(pick(r, 'qty')));
    let price = num(pick(r, 'price'));
    const total = num(pick(r, 'total'));
    if (!(price > 0) && total > 0 && qty > 0) price = total / qty;
    const fee = Math.abs(num(pick(r, 'fee'))) || 0;
    const d = new Date(pick(r, 'date'));
    const reason = !side ? 'no buy/sell' : !coin ? 'no coin' : !(qty > 0) ? 'no quantity' : !(price > 0) ? 'no price' : isNaN(d) ? 'bad date' : '';
    if (reason) { skipped.push({ line: i + 2, reason }); return; }
    trades.push({ date: d.toISOString().slice(0, 10), coin, side, qty, price, fee,
      exchange: pick(r, 'exchange'), notes: pick(r, 'notes'), account: pick(r, 'account') });
  });
  return { trades, skipped };
}

export function toCSV(trades) {
  const cols = ['date', 'account', 'coin', 'side', 'qty', 'price', 'fee', 'exchange', 'notes'];
  const esc = v => { const s = String(v ?? ''); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  return [cols.join(','), ...sortTrades(trades).map(t => cols.map(c => esc(t[c])).join(','))].join('\n');
}
