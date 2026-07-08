// Typed errors so the UI can react differently to each failure mode.
// The competition requires at least three handled error types — we
// surface four distinct, user-friendly ones.

export type AppErrorKind =
  | "WALLET_NOT_FOUND"
  | "USER_REJECTED"
  | "INSUFFICIENT_BALANCE"
  | "INVALID_AMOUNT"
  | "NETWORK";

export class AppError extends Error {
  kind: AppErrorKind;
  constructor(kind: AppErrorKind, message: string) {
    super(message);
    this.kind = kind;
    this.name = "AppError";
  }
}

const REJECT_HINTS = [
  "reject",
  "denied",
  "declined",
  "cancel",
  "user closed",
  "closed the modal",
  "not allowed",
];

const NOT_FOUND_HINTS = [
  "not available",
  "not installed",
  "no wallet",
  "could not be found",
  "not found",
  "unavailable",
  "is not detected",
];

const BALANCE_HINTS = ["insufficient", "underfunded", "not enough", "txinsufficientbalance", "balance"];

// Map an unknown thrown value (wallet kit / SDK / RPC) onto our taxonomy.
export function normalizeError(err: unknown): AppError {
  if (err instanceof AppError) return err;

  const raw =
    typeof err === "string"
      ? err
      : err && typeof err === "object"
        ? ((err as { message?: string }).message ?? JSON.stringify(err))
        : String(err);
  const msg = raw.toLowerCase();

  if (NOT_FOUND_HINTS.some((h) => msg.includes(h))) {
    return new AppError(
      "WALLET_NOT_FOUND",
      "Selected wallet isn't installed or available. Install it (e.g. Freighter) and try again.",
    );
  }
  if (REJECT_HINTS.some((h) => msg.includes(h))) {
    return new AppError("USER_REJECTED", "You rejected the request in your wallet.");
  }
  if (BALANCE_HINTS.some((h) => msg.includes(h))) {
    return new AppError("INSUFFICIENT_BALANCE", "Your account doesn't have enough XLM for this donation + fees.");
  }
  return new AppError("NETWORK", raw || "Something went wrong talking to the network.");
}

export const ERROR_LABEL: Record<AppErrorKind, string> = {
  WALLET_NOT_FOUND: "Wallet not found",
  USER_REJECTED: "Request rejected",
  INSUFFICIENT_BALANCE: "Insufficient balance",
  INVALID_AMOUNT: "Invalid amount",
  NETWORK: "Network error",
};
