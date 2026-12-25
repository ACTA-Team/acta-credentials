/**
 * API Response Types
 * Type definitions for all ACTA API endpoint responses
 */

/**
 * Configuration response from /config endpoint
 */
export interface ConfigResponse {
  rpcUrl: string;
  networkPassphrase: string;
  /** Network the API is serving ('mainnet' | 'testnet'). */
  networkType?: "mainnet" | "testnet";
  /**
   * `vc-vault-factory` contract id (v0.4.0). The SDK derives each owner's
   * single-tenant vault from this. `actaContractId` is a back-compat alias
   * that now also points at the factory.
   */
  factoryContractId?: string;
  actaContractId: string;
  /** Installed vault template WASM hash (hex). */
  vaultWasmHash?: string;
  /** `did-stellar-registry` contract id for the active network. */
  didStellarRegistryId?: string;
  /**
   * Version of the `did-stellar-registry` deployed on the active network
   * (e.g. `"0.3.0"`). Absent on API versions older than the v0.3.0 rollout.
   */
  didStellarRegistryVersion?: string;
  /**
   * Whether the deployed registry exposes `register_sponsored` (registry
   * v0.3.0+). Testnet today; mainnet runs v0.2.0 and reports `false`.
   * Absent on API versions that predate the flag — treat as unknown, not
   * as `false`.
   */
  didRegisterSponsoredSupported?: boolean;
  /**
   * Whether the API reports and renews how long credentials stay live on
   * Stellar. Testnet today. Absent on API versions that predate the feature.
   */
  credentialLifetimeSupported?: boolean;
}

/**
 * Health check response from /health endpoint
 */
export interface HealthResponse {
  status: string;
  timestamp: string;
  service: string;
  port?: number | string;
  env?: Record<string, unknown>;
}

/**
 * Transaction preparation response (prepare mode)
 * Returns unsigned XDR and network passphrase
 */
export interface TxPrepareResponse {
  xdr: string;
  network: string;
}

/**
 * Transaction submission response (submit mode)
 * Returns transaction ID
 */
export interface TxSubmitResponse {
  tx_id: string;
}

/**
 * Combined response for endpoints that support both prepare and submit
 * Type guard helpers are available to distinguish between prepare and submit responses
 */
export type TxResponse = TxPrepareResponse | TxSubmitResponse;

/**
 * Type guard to check if response is a prepare response
 */
export function isTxPrepareResponse(
  response: TxResponse
): response is TxPrepareResponse {
  return "xdr" in response && "network" in response;
}

/**
 * Type guard to check if response is a submit response
 */
export function isTxSubmitResponse(
  response: TxResponse
): response is TxSubmitResponse {
  return "tx_id" in response;
}

/**
 * Vault create response
 */
export type VaultCreateResponse = TxResponse;

/**
 * Vault authorize issuer response
 */
export type VaultAuthorizeIssuerResponse = TxResponse;

/**
 * Vault revoke issuer response
 */
export type VaultRevokeIssuerResponse = TxResponse;

/**
 * VC issue response
 */
export type VcIssueResponse = TxResponse;

/**
 * VC revoke response
 */
export type VcRevokeResponse = TxResponse;

/**
 * Vault revoke vault response
 */
export type VaultRevokeVaultResponse = TxResponse;

/**
 * Vault list VC IDs response.
 * Returned by `/contracts/vault/list-vc-ids`.
 */
export interface VaultListVcIdsResponse {
  /**
   * List of credential identifiers returned by the unified contracts API.
   * This is the preferred field for new integrations.
   */
  vc_ids?: string[];

  /**
   * Optional legacy-style field that may contain the same credential IDs.
   * Some lower-level contract helpers can still return this shape.
   */
  result?: string[];
}

/**
 * Vault get VC response.
 * Returned by `/contracts/vault/get-vc`.
 */
export interface VaultGetVcResponse {
  /**
   * Verifiable Credential object returned by the ACTA contract.
   * This is the high-level, normalized representation.
   */
  vc?: unknown;

  /**
   * Optional raw contract result (low-level Soroban data or legacy format).
   * Prefer using `vc` when available.
   */
  result?: unknown;
}

/**
 * Vault verify VC response.
 * Returned by `/contracts/vault/verify-vc`.
 */
export interface VaultVerifyVcResponse {
  /**
   * Verification status of the credential:
   * - `"valid"`: the credential is currently valid in the vault/issuance contract.
   * - `"revoked"`: the credential has been revoked.
   */
  status: "valid" | "revoked";

  /**
   * Optional ISO timestamp for when the VC entered the current `status`
   * (for example, revocation time when status is `"revoked"`).
   */
  since?: string;
}

/**
 * Contract version response from /contracts/version endpoint
 */
export interface ContractVersionResponse {
  version: string;
}

/**
 * Vault push response
 */
export type VaultPushResponse = TxResponse;

/**
 * Vault set new owner response
 */
export type VaultSetNewOwnerResponse = TxResponse;

/**
 * Vault set did_uri response
 */
export type VaultSetDidResponse = TxResponse;

/**
 * Sponsored vault create response
 */
export type SponsoredVaultCreateResponse = TxResponse;

/**
 * Sponsored DID registration response.
 * Returned by `/contracts/did/register-sponsored`.
 */
export type DidRegisterSponsoredResponse = TxResponse;

/** Points at a credential in somebody's vault. */
export interface CredentialRef {
  /** Holder: the owner of the vault (`G...` or `C...`). */
  owner: string;
  vcId: string;
  /** Salt the vault was deployed with, when it is not the default one. */
  userSalt?: string;
  /** Vault address, for vaults that cannot be derived from the owner. */
  vaultContract?: string;
}

/**
 * How a credential stands with Stellar's storage. Unrelated to revocation, and
 * to any expiration date written inside the credential.
 *
 * - `active`: 30 days or more left.
 * - `expiring`: less than 30 days left.
 * - `archived`: no longer live. Anyone can restore it.
 * - `not_found`: there is no such credential in that vault.
 */
export type LifetimeState = "active" | "expiring" | "archived" | "not_found";

/** Lifetime of one of the parts a credential relies on. */
export interface ComponentLifetime {
  state: Exclude<LifetimeState, "not_found">;
  live_until: string | null;
}

/** Until when a credential stays live on Stellar. */
export interface CredentialLifetime {
  owner: string;
  vc_id: string;
  vault_address: string;
  state: LifetimeState;
  /** Issuance status on chain. Archiving a credential does not change it. */
  credential_status: "valid" | "revoked" | "unknown";
  /** ISO timestamp, estimated. `null` when archived or not found. */
  live_until: string | null;
  live_until_ledger: number | null;
  days_left: number | null;
  /** Whether a renewal would achieve anything right now. */
  renewable: boolean;
  components: Partial<
    Record<
      "credential" | "vault" | "vault_registration" | "issuer_did",
      ComponentLifetime
    >
  >;
}

/**
 * Response from /contracts/vc/lifetime
 */
export interface VcLifetimeResponse {
  network: string;
  latest_ledger: number;
  /** The most a renewal can give, counted from today. It does not add up. */
  max_days: number;
  credentials: CredentialLifetime[];
}

/** A credential as the renewal endpoint names it. */
export interface RenewalItem {
  owner: string;
  vc_id: string;
  vault_address: string;
}

/**
 * Prepare response from /contracts/vc/renew
 */
export interface VcRenewPrepareResponse extends TxPrepareResponse {
  /** Archived credentials are restored first, and extended by a second transaction. */
  action: "restore" | "extend";
  /** The most the signer can be charged. The network returns what it does not use. */
  max_fee_xlm: string;
  /** What this transaction covers, and until when it leaves each credential live. */
  included: Array<RenewalItem & { live_until: string }>;
  skipped: Array<RenewalItem & { reason: "not_found" | "up_to_date" }>;
  /** Credentials that need another transaction after this one. */
  remaining: RenewalItem[];
}

/**
 * Response from /contracts/vc/renew
 */
export type VcRenewResponse = VcRenewPrepareResponse | TxSubmitResponse;
