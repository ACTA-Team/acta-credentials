import type { ActaClient } from "../client";
import { ActaApiError } from "../errors";
import {
  isTxPrepareResponse,
  isTxSubmitResponse,
} from "../types/api-responses";
import type {
  CredentialRef,
  RenewalItem,
  VcRenewPrepareResponse,
} from "../types/api-responses";

/** Credentials the API takes per call. */
export const MAX_CREDENTIALS_PER_CALL = 100;

/** One transaction of a renewal, already settled. */
export interface RenewalStep {
  txId: string;
  action: VcRenewPrepareResponse["action"];
  included: VcRenewPrepareResponse["included"];
}

export interface RenewalResult {
  steps: RenewalStep[];
  /** Credentials left untouched, and why. */
  skipped: VcRenewPrepareResponse["skipped"];
}

export interface RenewCredentialsArgs {
  credentials: readonly CredentialRef[];

  /** `G...` account that signs and pays. Must be the API key's wallet. */
  payer: string;

  /** Signs with the payer's wallet. Called once per transaction. */
  signTransaction: (
    unsignedXdr: string,
    opts: { networkPassphrase: string },
  ) => Promise<string>;

  /**
   * Told about each transaction as it settles. If a later one fails, `renew`
   * rejects but the settled ones stand: this is how to know which they were.
   */
  onStep?: (step: RenewalStep) => void;
}

const toRef = (item: RenewalItem): CredentialRef => ({
  owner: item.owner,
  vcId: item.vc_id,
  vaultContract: item.vault_address,
});

/**
 * Renew credentials until none needs another signature: large batches do not
 * fit in one transaction, and archived credentials take one to restore them
 * and one to extend them.
 *
 * Resolves with no steps when everything was up to date.
 */
export async function renewCredentials(
  client: Pick<ActaClient, "vcRenew">,
  { credentials, payer, signTransaction, onStep }: RenewCredentialsArgs,
): Promise<RenewalResult> {
  const result: RenewalResult = { steps: [], skipped: [] };

  for (let i = 0; i < credentials.length; i += MAX_CREDENTIALS_PER_CALL) {
    let pending: readonly CredentialRef[] = credentials.slice(
      i,
      i + MAX_CREDENTIALS_PER_CALL,
    );

    while (pending.length > 0) {
      const step = await prepare(client, pending, payer);
      result.skipped.push(...step.skipped);
      if (!step.transaction) break;

      const { xdr, network, action, included, remaining } = step.transaction;
      const signedXdr = await signTransaction(xdr, {
        networkPassphrase: network,
      });
      const submitted = await client.vcRenew({ signedXdr });
      if (!isTxSubmitResponse(submitted)) {
        throw new Error("Failed to submit renewal transaction");
      }

      const settled = { txId: submitted.tx_id, action, included };
      result.steps.push(settled);
      onStep?.(settled);
      pending = remaining.map(toRef);
    }
  }

  return result;
}

/** The next transaction to sign, or none when there is nothing left to do. */
async function prepare(
  client: Pick<ActaClient, "vcRenew">,
  credentials: readonly CredentialRef[],
  sourcePublicKey: string,
): Promise<{
  transaction?: VcRenewPrepareResponse;
  skipped: RenewalResult["skipped"];
}> {
  try {
    const response = await client.vcRenew({ credentials, sourcePublicKey });
    if (!isTxPrepareResponse(response)) {
      throw new Error("Failed to prepare renewal transaction");
    }
    return { transaction: response, skipped: response.skipped };
  } catch (err) {
    if (err instanceof ActaApiError && err.code === "nothing_to_renew") {
      const body = err.details as {
        details?: { skipped?: RenewalResult["skipped"] };
      };
      return { skipped: body.details?.skipped ?? [] };
    }
    throw err;
  }
}
