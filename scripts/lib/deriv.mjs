import { notify } from "./notify.mjs";
import { nowIso, readJson, writeJson } from "./io.mjs";

const DERIV_HOST = "ws.derivws.com";

export function derivSocketUrl(appId) {
  const id = String(appId || "").trim();
  if (!id) throw new Error("DERIV_APP_ID is missing.");
  return `wss://${DERIV_HOST}/websockets/v3?app_id=${encodeURIComponent(id)}`;
}

function request(socket, payload, reqId) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("Deriv request timed out")), 15000);
    const onMessage = (event) => {
      const msg = JSON.parse(String(event.data));
      if (msg.req_id !== reqId) return;
      clearTimeout(timer);
      socket.removeEventListener("message", onMessage);
      if (msg.error) reject(new Error(msg.error.message || "Deriv request failed"));
      else resolve(msg);
    };
    socket.addEventListener("message", onMessage);
    socket.send(JSON.stringify({ ...payload, req_id: reqId }));
  });
}

export async function readDerivAccount() {
  const token = process.env.DERIV_API_TOKEN || "";
  const appId = process.env.DERIV_APP_ID || "";
  if (!token || !appId) return null;
  if (process.env.CONNECTOR_MOCK === "1") {
    return { loginid: "CR0", balance: 100, currency: "USD", contracts: [], profit: [] };
  }
  const socket = new WebSocket(derivSocketUrl(appId));
  await new Promise((resolve, reject) => {
    socket.addEventListener("open", resolve);
    socket.addEventListener("error", () => reject(new Error("Could not open the Deriv WebSocket.")));
  });
  try {
    await request(socket, { authorize: token }, 1);
    const balanceMsg = await request(socket, { balance: 1 }, 2);
    const portfolioMsg = await request(socket, { portfolio: 1 }, 3);
    const profitMsg = await request(socket, { profit_table: 1, description: 1, limit: 20, sort: "DESC" }, 4);
    return {
      loginid: balanceMsg.balance?.loginid || "",
      balance: balanceMsg.balance?.balance ?? 0,
      currency: balanceMsg.balance?.currency || "",
      contracts: portfolioMsg.portfolio?.contracts || [],
      profit: profitMsg.profit_table?.transactions || [],
    };
  } finally {
    socket.close();
  }
}

export async function checkDerivCloses() {
  const snapshot = await readDerivAccount();
  if (!snapshot) return { skipped: true, closed: [] };
  const file = await readJson("routines/deriv.json", { openIds: [], last: null });
  const openIds = (snapshot.contracts || []).map((c) => c.contract_id);
  const closed = (file.openIds || []).filter((id) => !openIds.includes(id));
  const alerts = [];
  for (const id of closed) {
    const profit = (snapshot.profit || []).find((row) => row.contract_id === id);
    const text = `Deriv contract ${id} closed.${profit ? ` Sell ${profit.sell_price ?? "?"} buy ${profit.buy_price ?? "?"}.` : ""}`;
    alerts.push(text);
    await notify("Deriv contract closed", text);
  }
  await writeJson("routines/deriv.json", {
    openIds,
    last: {
      at: nowIso(),
      loginid: snapshot.loginid,
      balance: snapshot.balance,
      currency: snapshot.currency,
      contracts: snapshot.contracts,
      profit: snapshot.profit,
    },
  });
  return { skipped: false, closed: alerts, snapshot };
}
