export function githubErrorMessage(status: number, body: string, action: "read" | "write" | "list" | "delete" | "workflow" | "check"): string {
  let detail = "";
  try {
    const parsed = JSON.parse(body) as { message?: string };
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

export async function readGithubError(res: Response, action: "read" | "write" | "list" | "delete" | "workflow" | "check"): Promise<string> {
  const body = await res.text();
  return githubErrorMessage(res.status, body, action);
}
