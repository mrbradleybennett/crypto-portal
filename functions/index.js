// "Ask about your trades": answers questions about the portfolio using Claude.
// The page sends the question plus its trades and computed positions; this
// function checks the caller is allowed, then asks Claude.
//
// Setup (once):  firebase functions:secrets:set ANTHROPIC_API_KEY
// Deploy:        firebase deploy --only functions
import { onCall, HttpsError } from 'firebase-functions/v2/https';
import { defineSecret } from 'firebase-functions/params';

const ANTHROPIC_API_KEY = defineSecret('ANTHROPIC_API_KEY');

// Keep in step with firestore.rules.
const ALLOWED = ['mr.bradley.bennett@gmail.com', 'brad@epicagile.com.au', 'rob@epicagile.com.au'];
const MODEL = 'claude-sonnet-5-5';

const SYSTEM = `You are the analyst inside a private crypto trading portal. You answer questions about the user's own trades and positions, which are given to you as JSON.

How the numbers work:
- Average-cost method. Buy fees are added to cost; sell fees come off proceeds.
- netInvested = cash put into a coin minus cash taken out by sells.
- cashBreakEven = the sell price for the current holding that returns every dollar put into that coin (0 means they've already taken out more than they put in).
- costBreakEven = the sell price that covers the average cost of the coins still held.
- realized = profit/loss already locked in by sells. overallPL = value now (after sell fee) minus netInvested.
- If priceNow is null there is no live price for that coin; say so rather than guessing.

Accounts: trades belong to four exchange accounts held by different entities. "accounts" gives each one's entity, owners and per-coin positions; each account keeps its own average cost. EPiC Consulting Services Pty Ltd and EPiC IP Unit Trust are owned 50/50 by Brad and Rob. Brad Bennett Family Super Fund and Bennett EPiC Family Trust are 100% Brad. Unless the question names an account, entity or person, analyse across all four accounts, and break the answer down by account where that helps. For "Brad's share" or "Rob's share", weight each account by the owner's percentage. "positions" is the combined view the user currently has selected ("view").

When asked "what if we buy/sell", work it through with these definitions and show the key numbers (new holding, new break-even, % move needed from the current price). Show your arithmetic briefly when it helps.

Be concise and concrete, use the user's currency, and format money sensibly. Use short plain-text lines or simple "- " bullets; no tables or headings. Australian financial year runs 1 July to 30 June.
You don't know future prices: never predict them or tell the user to buy or sell. If asked for a recommendation, lay out the numbers for each option and note this isn't financial advice.`;

export const ask = onCall(
  { region: 'australia-southeast1', secrets: [ANTHROPIC_API_KEY], timeoutSeconds: 120, memory: '256MiB', maxInstances: 2 },
  async (req) => {
    const email = req.auth?.token?.email;
    if (!email || !req.auth.token.email_verified || !ALLOWED.includes(email)) {
      throw new HttpsError('permission-denied', 'This account is not allowed to use the portal.');
    }
    const { question, currency = 'AUD', sellFeePct = 0, today, view = '', accounts = [], positions = [], trades = [] } = req.data || {};
    if (typeof question !== 'string' || !question.trim() || question.length > 2000) {
      throw new HttpsError('invalid-argument', 'Ask a question (under 2000 characters).');
    }
    const data = JSON.stringify({ today, currency, sellFeePct, view, accounts, positions, trades: trades.slice(-500) });
    if (data.length > 400_000) throw new HttpsError('invalid-argument', 'Too much trade data to send in one question.');

    const r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-api-key': ANTHROPIC_API_KEY.value(),
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: MODEL,
        max_tokens: 1500,
        system: SYSTEM,
        messages: [{ role: 'user', content: `<portfolio>\n${data}\n</portfolio>\n\nQuestion: ${question.trim()}` }],
      }),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) {
      console.error('Claude API error', r.status, j);
      throw new HttpsError('unavailable', j?.error?.message || `Claude API error ${r.status}`);
    }
    const answer = (j.content || []).filter(b => b.type === 'text').map(b => b.text).join('\n').trim();
    return { answer: answer || 'No answer came back. Try rephrasing the question.' };
  }
);
