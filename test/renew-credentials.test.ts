// `client.ts` pulls in the identity provider, which imports the ESM-only
// @noble/ed25519. Stub it so Jest's CJS runtime can load the module graph.
jest.mock("@noble/ed25519", () => ({}));

import { ActaClient } from "../src/client";
import { ActaApiError } from "../src/errors";
import { renewCredentials } from "../src/utils/renew-credentials";
import type { VcRenewPrepareResponse } from "../src/types/api-responses";

const PAYER = "G_PAYER";

const item = (vcId: string) => ({
  owner: "G_HOLDER",
  vc_id: vcId,
  vault_address: "C_VAULT",
});

function prepared(
  action: "restore" | "extend",
  ids: string[],
  overrides: Partial<VcRenewPrepareResponse> = {},
): VcRenewPrepareResponse {
  return {
    xdr: `${action}-${ids.join("-")}`,
    network: "Test SDF Network ; September 2015",
    action,
    max_fee_xlm: "0.1",
    included: ids.map((id) => ({
      ...item(id),
      live_until: "2027-06-23T00:00:00.000Z",
    })),
    skipped: [],
    remaining: [],
    ...overrides,
  };
}

/** Answers prepares in order, and any submit with the XDR it was given. */
function fakeClient(...prepares: Array<VcRenewPrepareResponse | Error>) {
  const asked: string[][] = [];
  return {
    asked,
    vcRenew: async (payload: Parameters<ActaClient["vcRenew"]>[0]) => {
      if ("signedXdr" in payload) return { tx_id: `tx:${payload.signedXdr}` };
      asked.push(payload.credentials.map((c) => c.vcId));
      const next = prepares.shift();
      if (next instanceof Error) throw next;
      return next!;
    },
  };
}

const nothingToRenew = (id: string) =>
  new ActaApiError({
    status: 409,
    code: "nothing_to_renew",
    message: "None of these credentials can be renewed right now.",
    details: { details: { skipped: [{ ...item(id), reason: "up_to_date" }] } },
  });

const credential = (vcId: string) => ({ owner: "G_HOLDER", vcId });
const signTransaction = async (xdr: string) => `signed-${xdr}`;

describe("renewCredentials", () => {
  it("restores and then extends an archived credential, one signature each", async () => {
    const client = fakeClient(
      prepared("restore", ["a"], { remaining: [item("a")] }),
      prepared("extend", ["a"]),
    );

    const { steps } = await renewCredentials(client, {
      credentials: [credential("a")],
      payer: PAYER,
      signTransaction,
    });

    expect(steps.map((s) => [s.action, s.txId])).toEqual([
      ["restore", "tx:signed-restore-a"],
      ["extend", "tx:signed-extend-a"],
    ]);
  });

  it("goes on with what did not fit until nothing is left", async () => {
    const client = fakeClient(
      prepared("extend", ["a", "b"], { remaining: [item("c")] }),
      prepared("extend", ["c"]),
    );

    await renewCredentials(client, {
      credentials: ["a", "b", "c"].map(credential),
      payer: PAYER,
      signTransaction,
    });

    expect(client.asked).toEqual([["a", "b", "c"], ["c"]]);
  });

  it("asks for no more than 100 credentials at a time", async () => {
    const ids = Array.from({ length: 101 }, (_, i) => `vc-${i}`);
    const client = fakeClient(
      prepared("extend", ids.slice(0, 100)),
      prepared("extend", ids.slice(100)),
    );

    await renewCredentials(client, {
      credentials: ids.map(credential),
      payer: PAYER,
      signTransaction,
    });

    expect(client.asked.map((page) => page.length)).toEqual([100, 1]);
  });

  it("asks for no signature when everything is up to date", async () => {
    const sign = jest.fn();

    const result = await renewCredentials(fakeClient(nothingToRenew("a")), {
      credentials: [credential("a")],
      payer: PAYER,
      signTransaction: sign,
    });

    expect(result).toEqual({
      steps: [],
      skipped: [{ ...item("a"), reason: "up_to_date" }],
    });
    expect(sign).not.toHaveBeenCalled();
  });

  it("reports what had settled before a later transaction failed", async () => {
    const settled: string[] = [];
    const client = fakeClient(
      prepared("extend", ["a"], { remaining: [item("b")] }),
      new ActaApiError({
        status: 402,
        code: "insufficient_balance",
        message: "",
      }),
    );

    await expect(
      renewCredentials(client, {
        credentials: ["a", "b"].map(credential),
        payer: PAYER,
        signTransaction,
        onStep: (step) => settled.push(step.txId),
      }),
    ).rejects.toMatchObject({ code: "insufficient_balance" });
    expect(settled).toEqual(["tx:signed-extend-a"]);
  });
});

describe("ActaClient credential lifetime", () => {
  function client(config: object) {
    const c = new ActaClient("https://sandbox-api.acta.build" as never, "key");
    const post = jest.fn().mockResolvedValue({ data: {} });
    const get = jest.fn().mockResolvedValue({ data: config });
    Object.assign((c as unknown as { axios: object }).axios, { post, get });
    return { c, post };
  }

  it("is supported only where the API says so", async () => {
    await expect(
      client({
        credentialLifetimeSupported: true,
      }).c.supportsCredentialLifetime(),
    ).resolves.toBe(true);
    await expect(client({}).c.supportsCredentialLifetime()).resolves.toBe(
      false,
    );
  });

  it("looks credentials up and renews them on their endpoints", async () => {
    const { c, post } = client({});
    const credentials = [credential("a")];

    await c.vcLifetime({ credentials });
    await c.vcRenew({ credentials, sourcePublicKey: PAYER });

    expect(post.mock.calls).toEqual([
      ["/contracts/vc/lifetime", { credentials }],
      ["/contracts/vc/renew", { credentials, sourcePublicKey: PAYER }],
    ]);
  });
});
