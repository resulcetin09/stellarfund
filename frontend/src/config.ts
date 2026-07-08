// StellarFund — network & contract configuration (Testnet)
import { Networks } from "@stellar/stellar-sdk";

export const CONTRACT_ID = "CC6PHI6SVKZ3NAYYZBQUFGMACNP6T7ZUXFMLOQBX6QF6LQ5CM6PGR5VS";

// Stellar Asset Contract for native XLM on testnet.
export const NATIVE_SAC = "CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC";

export const RPC_URL = "https://soroban-testnet.stellar.org";
export const HORIZON_URL = "https://horizon-testnet.stellar.org";
export const NETWORK_PASSPHRASE = Networks.TESTNET;
export const EXPLORER_TX = "https://stellar.expert/explorer/testnet/tx";
export const EXPLORER_CONTRACT = "https://stellar.expert/explorer/testnet/contract";

// 1 XLM = 10^7 stroops. Amounts on-chain are i128 stroops.
export const STROOPS_PER_XLM = 10_000_000;
