import { useEffect, useState } from "react";
import Scene3D from "./components/Scene3D";
import DonationFeed from "./components/DonationFeed";
import StatusTracker, { type TxStatus } from "./components/StatusTracker";
import { useCampaign } from "./hooks/useCampaign";
import {
  donate,
  getBalanceXlm,
  shortAddr,
  toXlm,
  type DonateStep,
} from "./lib/stellar";
import {
  disconnectWallet,
  openWalletModal,
  restoreWallet,
} from "./lib/wallet";
import { normalizeError, ERROR_LABEL } from "./lib/errors";
import { CONTRACT_ID, EXPLORER_CONTRACT } from "./config";
import "./App.css";

const QUICK = [5, 10, 25, 50];

export default function App() {
  const { campaign, donations, loading, error, pulse, refresh } = useCampaign();

  const [address, setAddress] = useState<string | null>(null);
  const [walletName, setWalletName] = useState("");
  const [balance, setBalance] = useState<number | null>(null);
  const [amount, setAmount] = useState("10");
  const [status, setStatus] = useState<TxStatus>({ phase: "idle" });
  const [connecting, setConnecting] = useState(false);

  useEffect(() => {
    void restoreWallet().then((r) => {
      if (r) {
        setAddress(r.address);
        setWalletName(r.wallet.name);
        void refreshBalance(r.address);
      }
    });
  }, []);

  async function refreshBalance(addr: string) {
    try {
      setBalance(await getBalanceXlm(addr));
    } catch {
      setBalance(null);
    }
  }

  async function handleConnect() {
    setConnecting(true);
    setStatus({ phase: "idle" });
    try {
      const { address: addr, wallet } = await openWalletModal();
      setAddress(addr);
      setWalletName(wallet.name);
      void refreshBalance(addr);
    } catch (e) {
      const err = normalizeError(e);
      // A closed picker isn't worth a scary banner.
      if (err.kind !== "USER_REJECTED") {
        setStatus({ phase: "error", errorLabel: ERROR_LABEL[err.kind], message: err.message });
      }
    } finally {
      setConnecting(false);
    }
  }

  function handleDisconnect() {
    disconnectWallet();
    setAddress(null);
    setWalletName("");
    setBalance(null);
    setStatus({ phase: "idle" });
  }

  async function handleDonate() {
    if (!address) return;
    const value = parseFloat(amount);
    const onStep = (step: DonateStep) => setStatus({ phase: "pending", step });
    try {
      setStatus({ phase: "pending", step: "preparing" });
      const hash = await donate(address, value, onStep);
      setStatus({ phase: "success", hash });
      void refreshBalance(address);
      // Give the ledger a beat, then pull fresh state + events.
      setTimeout(refresh, 1500);
    } catch (e) {
      const err = normalizeError(e);
      setStatus({ phase: "error", errorLabel: ERROR_LABEL[err.kind], message: err.message });
    }
  }

  const goalXlm = campaign ? toXlm(campaign.goalStroops) : 0;
  const raisedXlm = campaign ? toXlm(campaign.raisedStroops) : 0;
  const progress = goalXlm > 0 ? Math.min(raisedXlm / goalXlm, 1) : 0;
  const pct = (progress * 100).toFixed(1);

  return (
    <div className="app">
      <div className="scene">
        <Scene3D progress={progress} pulse={pulse} />
      </div>

      <header className="topbar">
        <div className="brand">
          <span className="brand__mark">✦</span>
          <span className="brand__name">StellarFund</span>
          <span className="brand__tag">testnet</span>
        </div>
        {address ? (
          <div className="wallet">
            <div className="wallet__meta">
              <span className="wallet__name">{walletName}</span>
              <span className="wallet__addr">{shortAddr(address, 5)}</span>
            </div>
            {balance !== null && (
              <span className="wallet__bal">{balance.toFixed(2)} XLM</span>
            )}
            <button className="btn btn--ghost" onClick={handleDisconnect}>
              Disconnect
            </button>
          </div>
        ) : (
          <button className="btn btn--primary" onClick={handleConnect} disabled={connecting}>
            {connecting ? "Connecting…" : "Connect wallet"}
          </button>
        )}
      </header>

      <main className="panel">
        <div className="card card--hero">
          <span className="eyebrow">Crowdfunding mission</span>
          <h1 className="title">{campaign?.title ?? "Loading mission…"}</h1>
          <p className="subtitle">
            Back this campaign with real XLM on Stellar testnet. Every donation is a
            smart-contract call — tracked live, on-chain.
          </p>

          <div className="progress">
            <div className="progress__bar">
              <div className="progress__fill" style={{ width: `${pct}%` }} />
            </div>
            <div className="progress__nums">
              <strong>{raisedXlm.toLocaleString()} XLM</strong>
              <span>of {goalXlm.toLocaleString()} XLM goal</span>
            </div>
          </div>

          <div className="stats">
            <div className="stat">
              <span className="stat__val">{pct}%</span>
              <span className="stat__label">Funded</span>
            </div>
            <div className="stat">
              <span className="stat__val">{campaign?.donors ?? 0}</span>
              <span className="stat__label">Backers</span>
            </div>
            <div className="stat">
              <span className="stat__val">{donations.length}</span>
              <span className="stat__label">Recent txns</span>
            </div>
          </div>
          {error && <p className="inline-error">⚠ {error}</p>}
        </div>

        <div className="card card--action">
          <h2 className="card__title">Make a donation</h2>

          <div className="amount">
            <input
              type="number"
              min="0"
              step="1"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="amount__input"
              placeholder="0"
            />
            <span className="amount__unit">XLM</span>
          </div>

          <div className="chips">
            {QUICK.map((q) => (
              <button
                key={q}
                className={`chip${amount === String(q) ? " chip--on" : ""}`}
                onClick={() => setAmount(String(q))}
              >
                {q}
              </button>
            ))}
          </div>

          {address ? (
            <button
              className="btn btn--primary btn--block"
              onClick={handleDonate}
              disabled={status.phase === "pending"}
            >
              {status.phase === "pending" ? "Processing…" : `Donate ${amount || 0} XLM`}
            </button>
          ) : (
            <button
              className="btn btn--primary btn--block"
              onClick={handleConnect}
              disabled={connecting}
            >
              Connect wallet to donate
            </button>
          )}

          <StatusTracker status={status} />

          <a
            className="contract-link"
            href={`${EXPLORER_CONTRACT}/${CONTRACT_ID}`}
            target="_blank"
            rel="noreferrer"
          >
            Contract {shortAddr(CONTRACT_ID, 6)} ↗
          </a>
        </div>

        <div className="card card--feed">
          <DonationFeed donations={donations} myAddress={address} />
        </div>
      </main>

      {loading && <div className="bootloader">Connecting to Stellar testnet…</div>}
    </div>
  );
}
