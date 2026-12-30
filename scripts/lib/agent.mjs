import { mkdir } from "node:fs/promises";
import path from "node:path";
import { completeWithTools } from "./ai.mjs";
import { AGENT_TOOLS, listWorkspace, runConnector } from "./connectors.mjs";
import { clearChallengeReply } from "./challenge.mjs";
import { detectLanguage, languageInstruction } from "./language.mjs";
import { loadSkills, skillCatalog } from "./skills.mjs";
import { botNameFromEnv, loadJobProfilePrompt } from "./profile.mjs";

export async function runAgentJob(job, workspaceRoot) {
  const workspace = path.join(workspaceRoot, job.id);
  await mkdir(workspace, { recursive: true });
  const log = [];
  const lang = languageInstruction(detectLanguage(job.prompt));
  const skills = skillCatalog(await loadSkills());
  const profile = await loadJobProfilePrompt();
  const messages = [
    {
      role: "system",
      content:
        `You are ${botNameFromEnv()} working on the GitHub Actions computer. Use tools to finish the task. You may search, fetch pages, run shell commands, browse, track parcels, load skills, and write files. Never send email. Create drafts only. Never solve or bypass a CAPTCHA, login, OTP, 2FA, or security question. If a tool says a check needs the user, stop and say so. ${lang}\n${skills}\n${profile}`,
    },
    { role: "user", content: job.resumeNote ? `${job.prompt}\n\n${job.resumeNote}` : job.prompt },
  ];
  let finalText = "";
  try {
    for (let step = 0; step < 8; step++) {
      const turn = await completeWithTools({
        provider: job.provider,
        model: job.model,
        messages,
        tools: AGENT_TOOLS,
      });
      if (!turn.toolCalls.length) {
        finalText = turn.text || "Done.";
        log.push(`step ${step}: finished`);
        break;
      }
      messages.push({ role: "assistant", content: turn.text || "", tool_calls: turn.toolCalls });
      for (const call of turn.toolCalls) {
        const result = await runConnector(call.name, call.args || {}, {
          workspace,
          jobId: job.id,
          challengeReply: job.challengeReply,
        });
        log.push(`${call.name}: ${String(result).slice(0, 180)}`);
        messages.push({ role: "tool", name: call.name, content: String(result) });
      }
    }
  } catch (err) {
    if (err?.name === "ChallengeError") {
      if (job.challengeId) await clearChallengeReply(job.challengeId);
      return {
        paused: true,
        challenge: err.challenge,
        text: err.challenge?.prompt || "A security check needs you.",
        log,
        files: await listWorkspace(workspace),
        workspace,
      };
    }
    throw err;
  }
  if (job.challengeId) await clearChallengeReply(job.challengeId);
  const files = await listWorkspace(workspace);
  return { text: finalText || "Stopped after the step limit.", log, files, workspace };
}
