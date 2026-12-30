export async function fetchRecentMail(limit = 12, lastUid = 0) {
  if (process.env.CONNECTOR_MOCK === "1" || process.env.WORKER_MOCK_AI === "1") {
    return {
      lastUid: lastUid + 1,
      messages: [{ uid: lastUid + 1, from: "news@example.com", subject: "Mock mail", snippet: "This is a mocked inbox message." }],
    };
  }
  if (!process.env.GMAIL_ADDRESS || !process.env.GMAIL_APP_PASSWORD) {
    throw new Error("Set GMAIL_ADDRESS and GMAIL_APP_PASSWORD secrets");
  }
  const { ImapFlow } = await import("imapflow");
  const client = new ImapFlow({
    host: "imap.gmail.com",
    port: 993,
    secure: true,
    auth: { user: process.env.GMAIL_ADDRESS, pass: process.env.GMAIL_APP_PASSWORD },
    logger: false,
  });
  await client.connect();
  const lock = await client.getMailboxLock("INBOX");
  const messages = [];
  let maxUid = lastUid;
  try {
    const range = lastUid > 0 ? `${lastUid + 1}:*` : "1:*";
    for await (const msg of client.fetch(range, { uid: true, envelope: true, source: true })) {
      if (msg.uid <= lastUid) continue;
      maxUid = Math.max(maxUid, msg.uid);
      const source = msg.source?.toString("utf8") || "";
      messages.push({
        uid: msg.uid,
        from: msg.envelope?.from?.[0]?.address || "",
        subject: msg.envelope?.subject || "(no subject)",
        snippet: source.replace(/\s+/g, " ").slice(0, 400),
      });
    }
  } finally {
    lock.release();
    await client.logout();
  }
  return { lastUid: maxUid, messages: messages.slice(-limit) };
}
