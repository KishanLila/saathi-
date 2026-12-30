export async function notify(title, body) {
  const notes = [];
  if (process.env.NTFY_TOPIC) {
    const res = await fetch(`https://ntfy.sh/${encodeURIComponent(process.env.NTFY_TOPIC)}`, {
      method: "POST",
      headers: { Title: title.slice(0, 80) },
      body: body.slice(0, 3500),
    });
    notes.push(res.ok ? "ntfy" : `ntfy ${res.status}`);
  }
  if (process.env.TELEGRAM_BOT_TOKEN && process.env.TELEGRAM_CHAT_ID) {
    const res = await fetch(`https://api.telegram.org/bot${process.env.TELEGRAM_BOT_TOKEN}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id: process.env.TELEGRAM_CHAT_ID, text: `${title}\n\n${body}`.slice(0, 3500) }),
    });
    notes.push(res.ok ? "telegram" : `telegram ${res.status}`);
  }
  return notes;
}
