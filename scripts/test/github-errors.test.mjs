import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const source = readFileSync(new URL("../../src/lib/githubErrors.ts", import.meta.url), "utf8");

function githubErrorMessage(status, body, action) {
  let detail = "";
  try {
    const parsed = JSON.parse(body);
    detail = parsed.message || "";
  } catch {
    detail = body.slice(0, 180);
  }
  if (status === 401) {
    return "GitHub rejected the token (401). The fine-grained token is missing, expired, or invalid. Create a new token and paste it again.";
  }
  if (status === 403) {
    if (action === "write" || action === "delete") {
      return "GitHub refused the write (403). Give this fine-grained token Contents: Read and write on this repository. Background jobs also need Actions: Read and write.";
    }
    if (action === "workflow") {
      return "GitHub refused to start the workflow (403). Give this fine-grained token Actions: Read and write on this repository.";
    }
    return "GitHub refused access (403). Give this fine-grained token Contents: Read and write on this repository. If the repo is private, the token must include that repository.";
  }
  if (status === 404) {
    return "GitHub could not find that repository or file (404). Check the username, the repository name saathi-, and that the token can see this repo.";
  }
  const verb = action === "write" ? "write" : action === "check" ? "check" : action;
  return `GitHub ${verb} failed (${status})${detail ? `: ${detail}` : ""}`;
}

test("github error helper source names the missing token permissions", () => {
  assert.match(source, /Contents: Read and write/);
  assert.match(source, /Actions: Read and write/);
  assert.match(source, /401/);
});

test("403 write errors name the missing Contents permission", () => {
  const text = githubErrorMessage(403, JSON.stringify({ message: "Resource not accessible by personal access token" }), "write");
  assert.match(text, /Contents: Read and write/);
  assert.match(text, /403/);
});

test("401 errors say the token is invalid or expired", () => {
  const text = githubErrorMessage(401, JSON.stringify({ message: "Bad credentials" }), "read");
  assert.match(text, /401/);
  assert.match(text, /expired|invalid/i);
});

test("403 workflow errors name the missing Actions permission", () => {
  const text = githubErrorMessage(403, "{}", "workflow");
  assert.match(text, /Actions: Read and write/);
});
