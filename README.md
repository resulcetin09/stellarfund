# ✦ StellarFund — 3D Crowdfunding dApp on Stellar

A real-time, multi-wallet crowdfunding application built on **Stellar (Soroban)**.
Donors pledge **real XLM** into an on-chain smart contract through any Stellar wallet.
Every donation is a contract call — the campaign total, backer count and a live
activity feed update in real time by streaming Soroban contract **events**, all
wrapped in an animated **3D energy core** that fills as the campaign approaches its goal.

> Stellar Bootcamp — **Level 2 (Yellow Belt)** submission.

![StellarFund app](screenshots/app.png)

---

## 🌐 Live deployment facts (Testnet)

| | |
|---|---|
| **Network** | Stellar Testnet |
| **Deployed contract address** | `CC6PHI6SVKZ3NAYYZBQUFGMACNP6T7ZUXFMLOQBX6QF6LQ5CM6PGR5VS` |
| **Contract on explorer** | https://stellar.expert/explorer/testnet/contract/CC6PHI6SVKZ3NAYYZBQUFGMACNP6T7ZUXFMLOQBX6QF6LQ5CM6PGR5VS |
| **Example contract call — `donate` (verifiable tx hash)** | `11a905e7b867be835714a7411cdefe5f2c8fd51701a1a5680a49d78ce60dba91` |
| ↳ view it | https://stellar.expert/explorer/testnet/tx/11a905e7b867be835714a7411cdefe5f2c8fd51701a1a5680a49d78ce60dba91 |
| **`initialize` tx** | `7bc477e768f228b389704a1fbf5a211e1b4ecb5ed0b06e9f5fdfef85953bcb50` |
| **Asset** | Native XLM via its Stellar Asset Contract `CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC` |

> **Live demo:** *(optional)* deploy `frontend/` to Vercel/Netlify — see [Deploy the frontend](#deploy-the-frontend-optional). The dApp runs fully client-side against public Testnet RPC.

---

## 🔗 Wallet options available

StellarFund integrates **[StellarWalletsKit](https://github.com/Creit-Tech/Stellar-Wallets-Kit)**,
so users can connect with Freighter, xBull, Albedo, Lobstr, Hana, Rabet, Fordefi,
Ledger and more — including Opera's built-in wallet.

![Wallet options](screenshots/wallet-options.png)

---

## ✅ Level 2 requirements — where each is met

| Requirement | Status | Where |
|---|:---:|---|
| StellarWalletsKit multi-wallet integration | ✅ | `frontend/src/lib/wallet.ts` |
| **3+ error types handled** | ✅ | `frontend/src/lib/errors.ts` — *wallet not found*, *user rejected*, *insufficient balance* (+ *invalid amount*, *network*) |
| Contract **deployed on testnet** | ✅ | `CC6PHI6…M6PGR5VS` |
| Contract **called from the frontend** | ✅ | `donate` / `get_campaign` in `frontend/src/lib/stellar.ts` |
| Reading **and** writing contract data | ✅ | `get_campaign` / `contribution` (read) · `donate` / `withdraw` (write) |
| Event listening & **state synchronisation** | ✅ | `getEvents` polling in `stellar.ts` + `hooks/useCampaign.ts` |
| **Transaction status visible** (pending/success/fail) | ✅ | `frontend/src/components/StatusTracker.tsx` |
| Deploying a contract to testnet | ✅ | `contracts/crowdfund` + Stellar CLI |
| Minimum 2+ meaningful commits | ✅ | see git history |

---

## 🏗️ Architecture

```
StellarFund/
├─ contracts/crowdfund/          # Soroban smart contract (Rust)
│  └─ src/lib.rs                 #   initialize · donate · withdraw · get_campaign · contribution
│  └─ src/test.rs                #   5 unit tests (all passing)
├─ frontend/                     # React + Vite + TypeScript
│  └─ src/
│     ├─ lib/wallet.ts           #   StellarWalletsKit (multi-wallet, sign)
│     ├─ lib/stellar.ts          #   Soroban RPC: read state, donate, stream events
│     ├─ lib/errors.ts           #   typed error taxonomy
│     ├─ hooks/useCampaign.ts    #   polling + real-time event sync
│     └─ components/Scene3D.tsx  #   React Three Fiber energy core
└─ screenshots/
```

### The smart contract

A minimal but complete crowdfunding vault:

- `initialize(owner, token, title, goal, deadline)` — one-time setup.
- `donate(from, amount)` — pulls XLM from the donor into the contract, updates the
  running total & per-donor total, and **publishes a `donate` event** `(amount, new_total)`.
- `withdraw()` — the beneficiary claims the funds once the goal is met or the deadline passes.
- `get_campaign()` / `contribution(donor)` — read-only views.
- Typed errors: `AlreadyInitialized`, `NotInitialized`, `InvalidAmount`, `CampaignEnded`, …

### Real-time synchronisation

The frontend keeps state fresh with two loops (`useCampaign.ts`, every 5 s):
1. **State** — simulates `get_campaign` for the authoritative total/backers.
2. **Events** — polls Soroban `getEvents` for new `donate` events, feeding the live
   activity feed and triggering a burst animation in the 3D core.

---

## 🚀 Setup & run

### Prerequisites
- [Rust](https://rustup.rs/) + `wasm32v1-none` target
- [Stellar CLI](https://developers.stellar.org/docs/tools/cli/install-cli) `>= 22`
- [Node.js](https://nodejs.org/) `>= 20`

### 1) Frontend (uses the already-deployed contract)

```bash
cd frontend
npm install
npm run dev          # open the printed localhost URL
```

The contract address & network live in `frontend/src/config.ts` — the app works
out-of-the-box against the deployed Testnet contract. Connect a Testnet-funded
wallet and donate.

### 2) Build & test the contract (optional)

```bash
# from repo root
stellar contract build
cargo test -p crowdfund
```

### 3) Deploy your own instance (optional)

```bash
# create & fund an identity
stellar keys generate deployer --network testnet --fund

# deploy
stellar contract deploy \
  --wasm target/wasm32v1-none/release/crowdfund.wasm \
  --source deployer --network testnet
# -> prints your CONTRACT_ID

# initialize (native XLM SAC as the token)
stellar contract invoke --id <CONTRACT_ID> --source deployer --network testnet -- \
  initialize \
  --owner $(stellar keys address deployer) \
  --token CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC \
  --title "Orbital Observatory Mission" \
  --goal 1000000000 \
  --deadline <UNIX_TS>
```

Then update `CONTRACT_ID` in `frontend/src/config.ts`.

### Deploy the frontend (optional)

```bash
cd frontend
npm run build        # outputs frontend/dist
# drag `dist/` to Netlify, or `vercel deploy`, or any static host
```

---

## 🛡️ Error handling

All wallet/SDK/RPC failures pass through `normalizeError()` and are mapped to a small
taxonomy so the UI can react precisely:

| Error kind | Trigger | UX |
|---|---|---|
| `WALLET_NOT_FOUND` | selected wallet not installed/available | prompts to install |
| `USER_REJECTED` | user declines the request in-wallet | quiet, non-blocking notice |
| `INSUFFICIENT_BALANCE` | amount + fees exceed balance (pre-flight & on-chain) | shows available balance |
| `INVALID_AMOUNT` | non-positive / non-numeric input | inline guard |
| `NETWORK` | RPC / submission failure | generic retry message |

---

## 🧪 Tech stack

React 19 · TypeScript · Vite · React Three Fiber / three.js · @stellar/stellar-sdk ·
@creit.tech/stellar-wallets-kit · Soroban (Rust) · Stellar Testnet.

## 📄 License

MIT
