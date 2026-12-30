import test from "node:test";
import assert from "node:assert/strict";
import { webcrypto } from "node:crypto";

if (!globalThis.crypto) globalThis.crypto = webcrypto;

test("account file stores a salted email hash and decrypts only with the matching login", async () => {
  const { sealAccount, openAccount, hashLoginId } = await import("../../src/lib/loginCrypto.ts");
  const bundle = {
    githubOwner: "KishanLila",
    githubRepo: "saathi-",
    githubBranch: "main",
    githubToken: "token-for-test",
    syncPassphrase: "correct horse",
  };
  const file = await sealAccount("Person@Example.com", "correct horse", bundle);
  assert.equal(file.emailHash, await hashLoginId("person@example.com", file.emailSalt));
  assert.equal(JSON.stringify(file).includes("Person@Example.com"), false);
  assert.equal(JSON.stringify(file).includes("correct horse"), false);
  assert.equal(JSON.stringify(file).includes("token-for-test"), false);
  const opened = await openAccount(file, "person@example.com", "correct horse");
  assert.equal(opened.githubToken, "token-for-test");
  await assert.rejects(() => openAccount(file, "person@example.com", "wrong password"), /Incorrect login ID or password/);
  await assert.rejects(() => openAccount(file, "other@example.com", "correct horse"), /Incorrect login ID or password/);
});
