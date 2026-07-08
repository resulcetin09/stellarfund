import type { DonateStep } from "../lib/stellar";
import { EXPLORER_TX } from "../config";
import { shortAddr } from "../lib/stellar";

export type TxPhase = "idle" | "pending" | "success" | "error";

export interface TxStatus {
  phase: TxPhase;
  step?: DonateStep;
  hash?: string;
  errorLabel?: string;
  message?: string;
}

const STEPS: { key: DonateStep; label: string }[] = [
  { key: "preparing", label: "Preparing" },
  { key: "signing", label: "Signing" },
  { key: "submitting", label: "Submitting" },
  { key: "confirming", label: "Confirming" },
];

export default function StatusTracker({ status }: { status: TxStatus }) {
  if (status.phase === "idle") return null;

  const activeIdx = status.step ? STEPS.findIndex((s) => s.key === status.step) : -1;

  return (
    <div className={`status status--${status.phase}`}>
      {status.phase === "pending" && (
        <>
          <div className="status__row">
            <span className="spinner" />
            <span className="status__title">Transaction in progress…</span>
          </div>
          <ol className="steps">
            {STEPS.map((s, i) => {
              const state =
                i < activeIdx ? "done" : i === activeIdx ? "active" : "todo";
              return (
                <li key={s.key} className={`step step--${state}`}>
                  <span className="step__dot" />
                  {s.label}
                </li>
              );
            })}
          </ol>
        </>
      )}

      {status.phase === "success" && (
        <div className="status__row status__row--col">
          <div className="status__row">
            <span className="status__check">✓</span>
            <span className="status__title">Donation confirmed on-chain!</span>
          </div>
          {status.hash && (
            <a
              className="status__link"
              href={`${EXPLORER_TX}/${status.hash}`}
              target="_blank"
              rel="noreferrer"
            >
              View tx {shortAddr(status.hash, 6)} ↗
            </a>
          )}
        </div>
      )}

      {status.phase === "error" && (
        <div className="status__row status__row--col">
          <div className="status__row">
            <span className="status__cross">✕</span>
            <span className="status__title">{status.errorLabel ?? "Something went wrong"}</span>
          </div>
          {status.message && <p className="status__msg">{status.message}</p>}
        </div>
      )}
    </div>
  );
}
