import { useEffect, useState } from "react";
import { loadBills, saveBills, type BillRecord } from "../lib/bills";
import { readJsonFile, writeJsonFile } from "../lib/github";
import { uid } from "../lib/ids";
import type { AppSettings } from "../types";

export function BillsView({ settings }: { settings: AppSettings }) {
  const [bills, setBills] = useState<BillRecord[]>(() => loadBills());
  const [title, setTitle] = useState("");
  const [amount, setAmount] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [status, setStatus] = useState("");

  function commit(next: BillRecord[]) {
    setBills(next);
    saveBills(next);
    if (settings.githubToken) void writeJsonFile(settings, "routines/bills.json", { bills: next }, "Update bills from Saathi").catch(() => {});
  }

  useEffect(() => {
    if (!settings.githubOwner || !settings.githubRepo) return;
    void readJsonFile(settings, "routines/bills.json", { bills: [] as BillRecord[] })
      .then((file) => {
        if (file.bills?.length) {
          setBills(file.bills);
          saveBills(file.bills);
        }
      })
      .catch(() => {});
  }, [settings]);

  if (!settings.connectors.bills) {
    return (
      <div className="page">
        <h1>Bills</h1>
        <p className="muted">Turn on Bills and recharge in Connectors.</p>
      </div>
    );
  }

  return (
    <div className="page">
      <h1>Bills and recharge</h1>
      <p className="muted">Saathi can pick bills out of Gmail. Reminders go 3 days and 1 day before the due date. It never pays a bill.</p>
      <section className="card">
        <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Electricity, Jio recharge, card…" />
        <input value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="Amount" />
        <input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
        <button
          className="primary"
          onClick={() => {
            if (!title.trim()) return;
            commit([{ id: uid("bill"), kind: "other", title: title.trim(), amount, dueDate, source: "manual", paid: false, createdAt: new Date().toISOString() }, ...bills]);
            setTitle("");
          }}
        >
          Add bill
        </button>
      </section>
      {bills.map((bill) => (
        <section key={bill.id} className="card">
          <strong>{bill.title}</strong>
          <p>₹{bill.amount || "?"} due {bill.dueDate || "unknown"} · {bill.paid ? "paid" : "open"}</p>
          <button onClick={() => commit(bills.map((b) => (b.id === bill.id ? { ...b, paid: !b.paid } : b)))}>{bill.paid ? "Mark unpaid" : "Mark paid"}</button>
        </section>
      ))}
      <p className="hint">{status}</p>
      <button onClick={() => setStatus("Background mail checks add new bills when Gmail IMAP secrets are set.")}>How bills are found</button>
    </div>
  );
}
