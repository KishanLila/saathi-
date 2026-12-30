import type { AppSettings } from "../types";

export interface DerivSnapshot {
  loginid: string;
  balance: number;
  currency: string;
  contracts: { contract_id: number; contract_type?: string; buy_price?: number; longcode?: string; underlying_symbol?: string }[];
  profit: { contract_id?: number; buy_price?: number; sell_price?: number; payout?: number; shortcode?: string }[];
}

const DERIV_HOST = "ws.derivws.com";

export function derivSocketUrl(appId: string): string {
  const id = appId.trim();
  if (!id) throw new Error("Enter your own Deriv app id in Connectors.");
  return `wss://${DERIV_HOST}/websockets/v3?app_id=${encodeURIComponent(id)}`;
}

export async function derivSnapshot(settings: AppSettings): Promise<DerivSnapshot> {
  const token = settings.connectors.derivToken.trim();
  const appId = settings.connectors.derivAppId.trim();
  if (!token || !appId) throw new Error("Add your Deriv API token and app id in Connectors. Use a read-only token.");
  const socket = new WebSocket(derivSocketUrl(appId));
  const pending = new Map<number, { resolve: (value: Record<string, unknown>) => void; reject: (err: Error) => void }>();
  let req = 1;
  const send = (payload: Record<string, unknown>) =>
    new Promise<Record<string, unknown>>((resolve, reject) => {
      const req_id = req++;
      pending.set(req_id, { resolve, reject });
      socket.send(JSON.stringify({ ...payload, req_id }));
    });

  await new Promise<void>((resolve, reject) => {
    socket.onopen = () => resolve();
    socket.onerror = () => reject(new Error("Could not open the Deriv WebSocket."));
  });

  socket.onmessage = (event) => {
    const msg = JSON.parse(String(event.data)) as Record<string, unknown> & { req_id?: number; error?: { message?: string } };
    const waiter = msg.req_id ? pending.get(msg.req_id) : undefined;
    if (!waiter) return;
    pending.delete(msg.req_id!);
    if (msg.error) waiter.reject(new Error(msg.error.message || "Deriv request failed"));
    else waiter.resolve(msg);
  };

  try {
    const auth = await send({ authorize: token });
    const authorize = auth.authorize as { loginid?: string; balance?: number; currency?: string } | undefined;
    const balanceMsg = await send({ balance: 1 });
    const balance = balanceMsg.balance as { balance?: number; currency?: string; loginid?: string } | undefined;
    const portfolioMsg = await send({ portfolio: 1 });
    const portfolio = portfolioMsg.portfolio as { contracts?: DerivSnapshot["contracts"] } | undefined;
    const profitMsg = await send({ profit_table: 1, description: 1, limit: 20, sort: "DESC" });
    const profit = profitMsg.profit_table as { transactions?: DerivSnapshot["profit"] } | undefined;
    return {
      loginid: balance?.loginid || authorize?.loginid || "",
      balance: balance?.balance ?? authorize?.balance ?? 0,
      currency: balance?.currency || authorize?.currency || "",
      contracts: portfolio?.contracts || [],
      profit: profit?.transactions || [],
    };
  } finally {
    socket.close();
  }
}

export function watchDerivCloses(settings: AppSettings, onClose: (text: string) => void): () => void {
  const token = settings.connectors.derivToken.trim();
  const appId = settings.connectors.derivAppId.trim();
  if (!settings.connectors.deriv || !token || !appId) return () => {};
  const socket = new WebSocket(derivSocketUrl(appId));
  let req = 1;
  const openIds = new Set<number>();
  socket.onopen = () => socket.send(JSON.stringify({ authorize: token, req_id: req++ }));
  socket.onmessage = (event) => {
    const msg = JSON.parse(String(event.data)) as {
      msg_type?: string;
      portfolio?: { contracts?: { contract_id: number }[] };
      proposal_open_contract?: { contract_id?: number; is_sold?: number; is_expired?: number; profit?: number; status?: string };
      error?: { message?: string };
    };
    if (msg.msg_type === "authorize" && !msg.error) socket.send(JSON.stringify({ portfolio: 1, req_id: req++ }));
    if (msg.msg_type === "portfolio") {
      for (const contract of msg.portfolio?.contracts || []) {
        if (openIds.has(contract.contract_id)) continue;
        openIds.add(contract.contract_id);
        socket.send(JSON.stringify({ proposal_open_contract: 1, contract_id: contract.contract_id, subscribe: 1, req_id: req++ }));
      }
    }
    const open = msg.proposal_open_contract;
    if (open && (open.is_sold || open.is_expired || open.status === "sold")) {
      onClose(`Deriv contract ${open.contract_id} closed. Profit ${open.profit ?? "?"}.`);
    }
  };
  const ping = window.setInterval(() => {
    if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify({ ping: 1 }));
  }, 60000);
  return () => {
    window.clearInterval(ping);
    socket.close();
  };
}

export const DERIV_RISK =
  "Deriv contracts can lose the full stake. Saathi only reads balance, open contracts, and the profit table. It never places or sells a trade unless you confirm that action yourself. This is not investment advice.";
