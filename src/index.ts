/**
 * Entry point for the ACTA SDK.
 *
 * Exposes the provider, client hooks, environment base URLs,
 * and re-exports hooks and types.
 */
export { ActaConfig } from "./providers/ActaProvider";
export { useActaClient } from "./providers/ActaClientContext";

/** Base API URL for ACTA mainnet. */
export const mainNet = "https://production-api.acta.build";
/** Base API URL for ACTA testnet. */
export const testNet = "https://sandbox-api.acta.build";

/** Re-export all hooks. */
export * from "./hooks";
/** Re-export all type definitions. */
export * from "./types";

/**
 * Re-export the issuer-identity layer. Most consumers do not need to
 * import from here — `useCredential().issue()` and
 * `ActaClient.getOrCreateIssuerIdentity()` cover the common path.
 */
export * from "./identity";

/** Direct access to the HTTP client for advanced flows. */
export { ActaClient } from "./client";
export type { ActaClientIdentityOptions } from "./client";

/** Renews credentials outside React, with an `ActaClient`. */
export { renewCredentials } from "./utils/renew-credentials";
export type {
  RenewalResult,
  RenewalStep,
  RenewCredentialsArgs,
} from "./utils/renew-credentials";

/** Normalized error type thrown by every client request. */
export { ActaApiError, normalizeError } from "./errors";
