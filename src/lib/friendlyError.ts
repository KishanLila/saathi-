export function friendlyError(raw: string): string {
  const text = raw || "Something went wrong.";
  if (/thought_signature|thoughtSignature/i.test(text)) {
    return "The assistant lost the thread of a tool call. Retry, and Saathi will send the tool result again.";
  }
  if (/API key|API_KEY|401|403|PERMISSION_DENIED|unauthenticated/i.test(text)) {
    return "The AI key was rejected. Check the key in Settings, then retry.";
  }
  if (/quota|rate limit|429|RESOURCE_EXHAUSTED/i.test(text)) {
    return "The AI service is busy or out of quota. Wait a moment, then retry.";
  }
  if (/network|Failed to fetch|timeout|offline/i.test(text)) {
    return "Saathi could not reach the AI service. Check the connection, then retry.";
  }
  if (text.length > 180 || /https?:\/\//.test(text)) {
    return "The assistant could not finish that reply. Retry, or open Details to see the service message.";
  }
  return text;
}
