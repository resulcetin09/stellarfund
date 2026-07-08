// Multi-wallet integration via StellarWalletsKit (v2 static API).
// defaultModules() loads every wallet that needs no extra config —
// Freighter, xBull, Albedo, Lobstr, Hana, Rabet, Hot, and more,
// including Opera's built-in wallet where available.
import {
  StellarWalletsKit,
  Networks as KitNetworks,
  type ISupportedWallet,
} from "@creit.tech/stellar-wallets-kit";
import { defaultModules } from "@creit.tech/stellar-wallets-kit/modules/utils";
import { NETWORK_PASSPHRASE } from "../config";
import { normalizeError } from "./errors";

const STORAGE_KEY = "stellarfund:walletId";

let ready = false;
function ensureInit() {
  if (ready) return;
  StellarWalletsKit.init({
    modules: defaultModules(),
    network: KitNetworks.TESTNET,
  });
  ready = true;
}

export interface WalletInfo {
  id: string;
  name: string;
}

export function listWallets(): Promise<ISupportedWallet[]> {
  ensureInit();
  return StellarWalletsKit.refreshSupportedWallets();
}

// Open the kit's wallet picker; resolve with the connected address.
export async function openWalletModal(): Promise<{ address: string; wallet: WalletInfo }> {
  ensureInit();
  try {
    const { address } = await StellarWalletsKit.authModal();
    const mod = StellarWalletsKit.selectedModule;
    const wallet: WalletInfo = { id: mod.productId, name: mod.productName };
    localStorage.setItem(STORAGE_KEY, wallet.id);
    return { address, wallet };
  } catch (e) {
    throw normalizeError(e);
  }
}

// Silently restore a previously connected wallet on page load.
export async function restoreWallet(): Promise<{ address: string; wallet: WalletInfo } | null> {
  const id = localStorage.getItem(STORAGE_KEY);
  if (!id) return null;
  ensureInit();
  try {
    StellarWalletsKit.setWallet(id);
    const { address } = await StellarWalletsKit.getAddress();
    const mod = StellarWalletsKit.selectedModule;
    return { address, wallet: { id, name: mod?.productName ?? id } };
  } catch {
    localStorage.removeItem(STORAGE_KEY);
    return null;
  }
}

export function disconnectWallet() {
  localStorage.removeItem(STORAGE_KEY);
  try {
    void StellarWalletsKit.disconnect();
  } catch {
    /* no-op */
  }
}

// Sign an XDR with the active wallet. Throws a normalized AppError.
export async function signXdr(xdr: string, address: string): Promise<string> {
  ensureInit();
  try {
    const { signedTxXdr } = await StellarWalletsKit.signTransaction(xdr, {
      address,
      networkPassphrase: NETWORK_PASSPHRASE,
    });
    return signedTxXdr;
  } catch (e) {
    throw normalizeError(e);
  }
}
