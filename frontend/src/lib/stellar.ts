// All Soroban RPC interaction: reading campaign state, sending a
// donation (prepare → sign → submit → confirm) and streaming events.
import {
  Account,
  Address,
  Contract,
  Networks,
  TransactionBuilder,
  BASE_FEE,
  nativeToScVal,
  scValToNative,
  rpc,
} from "@stellar/stellar-sdk";
import {
  CONTRACT_ID,
  HORIZON_URL,
  NETWORK_PASSPHRASE,
  RPC_URL,
  STROOPS_PER_XLM,
} from "../config";
import { AppError, normalizeError } from "./errors";
import { signXdr } from "./wallet";

const server = new rpc.Server(RPC_URL, { allowHttp: false });

// Any valid, funded account works as the source for read-only simulation.
const READ_SOURCE = "GDNSISXTTQXJ45TTVK75QP5OORBVE5IZVY4TUDRXAG3ZLZSA4MUYOMSK";

export interface Campaign {
  owner: string;
  token: string;
  title: string;
  goalStroops: bigint;
  deadline: number;
  raisedStroops: bigint;
  donors: number;
  withdrawn: boolean;
}

export interface DonationEvent {
  id: string;
  txHash: string;
  donor: string;
  amountStroops: bigint;
  totalStroops: bigint;
  ledger: number;
  at?: string;
}

export type DonateStep = "preparing" | "signing" | "submitting" | "confirming";

export const toXlm = (stroops: bigint | number): number =>
  Number(stroops) / STROOPS_PER_XLM;

export const toStroops = (xlm: number): bigint =>
  BigInt(Math.round(xlm * STROOPS_PER_XLM));

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function simSource() {
  return new Account(READ_SOURCE, "0");
}

// Read the full campaign snapshot by simulating get_campaign.
export async function getCampaign(): Promise<Campaign> {
  try {
    const contract = new Contract(CONTRACT_ID);
    const tx = new TransactionBuilder(simSource(), {
      fee: BASE_FEE,
      networkPassphrase: NETWORK_PASSPHRASE,
    })
      .addOperation(contract.call("get_campaign"))
      .setTimeout(30)
      .build();

    const sim = await server.simulateTransaction(tx);
    if (rpc.Api.isSimulationError(sim)) {
      throw new AppError("NETWORK", sim.error);
    }
    const raw = scValToNative(sim.result!.retval) as {
      owner: string;
      token: string;
      title: string;
      goal: bigint;
      deadline: bigint;
      raised: bigint;
      donors: number;
      withdrawn: boolean;
    };
    return {
      owner: raw.owner,
      token: raw.token,
      title: raw.title,
      goalStroops: BigInt(raw.goal),
      deadline: Number(raw.deadline),
      raisedStroops: BigInt(raw.raised),
      donors: Number(raw.donors),
      withdrawn: Boolean(raw.withdrawn),
    };
  } catch (e) {
    throw normalizeError(e);
  }
}

export async function getBalanceXlm(address: string): Promise<number> {
  const res = await fetch(`${HORIZON_URL}/accounts/${address}`);
  if (!res.ok) {
    if (res.status === 404) return 0; // unfunded account
    throw new AppError("NETWORK", `Couldn't load balance (${res.status}).`);
  }
  const data = (await res.json()) as {
    balances: { asset_type: string; balance: string }[];
  };
  const native = data.balances.find((b) => b.asset_type === "native");
  return native ? parseFloat(native.balance) : 0;
}

// Full donation flow. `onStep` drives the UI status tracker.
export async function donate(
  address: string,
  amountXlm: number,
  onStep: (s: DonateStep) => void,
): Promise<string> {
  if (!Number.isFinite(amountXlm) || amountXlm <= 0) {
    throw new AppError("INVALID_AMOUNT", "Enter a donation amount greater than zero.");
  }

  // Pre-flight balance check so we can show a clean, specific error.
  const balance = await getBalanceXlm(address);
  if (balance <= 0) {
    throw new AppError(
      "INSUFFICIENT_BALANCE",
      "This account isn't funded on testnet yet. Fund it via Friendbot first.",
    );
  }
  if (amountXlm + 0.5 > balance) {
    throw new AppError(
      "INSUFFICIENT_BALANCE",
      `You only have ${balance.toFixed(2)} XLM. Leave ~0.5 XLM for fees & reserves.`,
    );
  }

  try {
    onStep("preparing");
    const source = await server.getAccount(address);
    const contract = new Contract(CONTRACT_ID);
    const op = contract.call(
      "donate",
      new Address(address).toScVal(),
      nativeToScVal(toStroops(amountXlm), { type: "i128" }),
    );
    const built = new TransactionBuilder(source, {
      fee: (Number(BASE_FEE) * 100).toString(),
      networkPassphrase: NETWORK_PASSPHRASE,
    })
      .addOperation(op)
      .setTimeout(120)
      .build();

    const prepared = await server.prepareTransaction(built);

    onStep("signing");
    const signedXdr = await signXdr(prepared.toXDR(), address);
    const signedTx = TransactionBuilder.fromXDR(signedXdr, Networks.TESTNET);

    onStep("submitting");
    const sent = await server.sendTransaction(signedTx);
    if (sent.status === "ERROR") {
      throw new AppError("NETWORK", extractSendError(sent));
    }
    const hash = sent.hash;

    onStep("confirming");
    let result = await server.getTransaction(hash);
    let tries = 0;
    while (result.status === rpc.Api.GetTransactionStatus.NOT_FOUND && tries < 30) {
      await sleep(1200);
      result = await server.getTransaction(hash);
      tries++;
    }
    if (result.status !== rpc.Api.GetTransactionStatus.SUCCESS) {
      throw new AppError("NETWORK", `Transaction failed on-chain (status: ${result.status}).`);
    }
    return hash;
  } catch (e) {
    throw normalizeError(e);
  }
}

function extractSendError(sent: rpc.Api.SendTransactionResponse): string {
  const codes = sent.errorResult?.result().switch().name;
  if (codes?.toLowerCase().includes("insufficient")) {
    return "Insufficient balance to cover the transaction.";
  }
  return `Submission rejected (${codes ?? "unknown"}).`;
}

// Poll contract events. Returns donate events plus the ledger cursor to
// resume from next time, so the feed only ever fetches new activity.
export async function fetchDonations(
  startLedger?: number,
): Promise<{ events: DonationEvent[]; latestLedger: number }> {
  try {
    const latest = await server.getLatestLedger();
    const from =
      startLedger && startLedger > 0
        ? startLedger
        : Math.max(latest.sequence - 4000, 1);

    const res = await server.getEvents({
      startLedger: from,
      filters: [{ type: "contract", contractIds: [CONTRACT_ID] }],
      limit: 200,
    });

    const events: DonationEvent[] = [];
    for (const e of res.events) {
      const topics = e.topic.map((t) => scValToNative(t));
      if (topics[0] !== "donate") continue;
      const value = scValToNative(e.value) as [bigint, bigint];
      events.push({
        id: e.id,
        txHash: (e as { txHash?: string }).txHash ?? e.id,
        donor: String(topics[1]),
        amountStroops: BigInt(value[0]),
        totalStroops: BigInt(value[1]),
        ledger: e.ledger,
        at: (e as { ledgerClosedAt?: string }).ledgerClosedAt,
      });
    }
    return { events, latestLedger: res.latestLedger };
  } catch {
    // Non-fatal: the feed just won't update this tick.
    return { events: [], latestLedger: startLedger ?? 0 };
  }
}

export const shortAddr = (a: string, n = 4): string =>
  a.length > 2 * n + 2 ? `${a.slice(0, n)}…${a.slice(-n)}` : a;
