# Crypto Portal

A private website for logging crypto trades and working out break-even prices. It is built the same way as Rate My Year: the page is hosted on GitHub Pages, and Firebase handles Google sign-in, the trades database and the "Ask" function.

## What it does

- **Trades:** add, edit and delete buys and sells (date, coin, quantity, price, fee, exchange, notes). **Import CSV** reads exports from most exchanges and skips trades that are already saved. **Export CSV** downloads everything.
- **Positions:** shows your holding, average cost, live price (from CoinGecko, in AUD by default), value and profit or loss for each coin. You can type a price to override the live one.
- **Break-even:** the price you'd need to sell your whole holding at to get back every dollar you've put into that coin. It counts cash already taken out by earlier sells, buy fees, and the sell fee % set at the top. It also shows the % move needed from today's price.
- **What if…**
  - **We buy:** buy X coins (or spend $Y) at a given price. Shows the new holding, average cost and break-even.
  - **We sell:** sell X coins at a given price. Shows the cash received, the profit or loss on the sale, and the break-even on what's left.
  - **Get break-even to…:** enter a target break-even. Shows how many coins you'd need to buy at a given price to reach it.
- **Ask about your trades:** plain-English questions answered by Claude, using your trades and positions. This step is optional (see step 7).

The maths uses the average-cost method and lives in `js/calc.js`. Run `npm test` to check it.

## Files

| File | What it does |
|---|---|
| `index.html` | The whole portal |
| `js/calc.js` | Positions, break-even, what-ifs, CSV |
| `firebase-config.js` | Your Firebase web settings (fill in, step 3) |
| `firestore.rules` | Who can read and write trades (your email only) |
| `functions/index.js` | The "Ask" function that calls Claude |
| `firebase.json`, `.firebaserc` | Firebase project settings |
| `tests/calc.test.mjs` | Checks for the break-even maths |

## Set it up (about 20 minutes, one time)

### 1. Create the Firebase project
Go to <https://console.firebase.google.com>, choose **Create a project**, and name it something like `crypto-portal`. You can leave Analytics off. Make a note of the **Project ID**.

### 2. Turn on sign-in and the database
- **Build → Authentication → Get started → Sign-in method → Google**: switch it on and save.
- **Build → Firestore Database → Create database**: choose **australia-southeast2 (Melbourne)** and **production mode**.

### 3. Connect this folder
- **Project settings → Your apps → Web (</>)**: register an app, then copy the config values into `firebase-config.js`.
- Put your Project ID in `.firebaserc`.
- Your Google email is set to `mr.bradley.bennett@gmail.com` in `firestore.rules` and in `functions/index.js`. If you sign in with a different address, change both. Add a partner's email to both files to give them access too.

### 4. Deploy the security rules
```
npm install -g firebase-tools
firebase login
firebase deploy --only firestore:rules
```

### 5. Put the front end on GitHub
1. Create a new repo on GitHub (for example `crypto-portal`) and push this folder to it.
2. In the repo, go to **Settings → Pages → Deploy from a branch → main / (root)**.
3. Optional: to use your own domain, add a `CNAME` file containing the domain and point its DNS at GitHub Pages, as you did for ratemyyear.com.

### 6. Allow the site to sign in
In Firebase, go to **Authentication → Settings → Authorized domains** and add `mrbradleybennett.github.io` (and your own domain if you use one).

Open the site and sign in with Google. That's everything except Ask.

### 7. Turn on "Ask about your trades" (optional)
This step needs Firebase's **Blaze** (pay-as-you-go) plan, because Cloud Functions call out to the internet. At personal scale the Firebase side should stay inside the free allowance. Claude API usage is billed to your Anthropic account, usually a few cents per question.
```
cd functions && npm install && cd ..
firebase functions:secrets:set ANTHROPIC_API_KEY     # paste a key from console.anthropic.com
firebase deploy --only functions
```

## Good to know
- Enter trade prices in the same currency as the selector at the top (AUD by default).
- Live prices come from CoinGecko's free API. Coins it can't find show "enter", so type the price in.
- Trades sit in one shared `trades` collection, so everyone on the allowed list sees the same portfolio.
- Nothing here is financial advice. The numbers are only as accurate as the trades you enter.
