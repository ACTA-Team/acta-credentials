import { useMemo } from "react";
import { useActaClient } from "../providers/ActaClientContext";
import type { CredentialLifetime, CredentialRef } from "../types/api-responses";
import {
  MAX_CREDENTIALS_PER_CALL,
  renewCredentials,
} from "../utils/renew-credentials";
import type {
  RenewalResult,
  RenewCredentialsArgs,
} from "../utils/renew-credentials";

/**
 * Hook for how long credentials stay live on Stellar.
 *
 * Unrelated to revocation, and to any expiration date written inside the
 * credential: renewing changes neither.
 *
 * **Testnet only.** Use `isSupported` to branch before showing the feature.
 */
export function useCredentialLifetime() {
  const client = useActaClient();

  return useMemo(
    () => ({
      /** Whether the connected API reports and renews credential lifetime. */
      isSupported: (): Promise<boolean> => client.supportsCredentialLifetime(),

      /**
       * Look up any number of credentials, whoever holds or issued them.
       * @returns One entry per credential, in the order given.
       */
      getLifetimes: async (
        credentials: readonly CredentialRef[],
      ): Promise<CredentialLifetime[]> => {
        const lifetimes: CredentialLifetime[] = [];
        for (let i = 0; i < credentials.length; i += MAX_CREDENTIALS_PER_CALL) {
          const page = await client.vcLifetime({
            credentials: credentials.slice(i, i + MAX_CREDENTIALS_PER_CALL),
          });
          lifetimes.push(...page.credentials);
        }
        return lifetimes;
      },

      /**
       * Extend credentials to the maximum, about 180 days from today, and
       * restore the archived ones. `payer` signs and pays the network in XLM,
       * once per transaction the job takes.
       */
      renew: (args: RenewCredentialsArgs): Promise<RenewalResult> =>
        renewCredentials(client, args),
    }),
    [client],
  );
}
