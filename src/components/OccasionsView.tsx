import { useState } from "react";
import { greetingFor, upcomingFestivals, type Occasion } from "../lib/festivals";
import { loadProfile, saveProfile } from "../lib/profile";
import { uid } from "../lib/ids";
import type { AppSettings } from "../types";

export function OccasionsView({ settings }: { settings: AppSettings }) {
  const [profile, setProfile] = useState(() => loadProfile());
  const [name, setName] = useState("");
  const [date, setDate] = useState("");
  const [kind, setKind] = useState<Occasion["kind"]>("birthday");
  const occasions = profile.occasions || [];

  function commit(next: Occasion[]) {
    const saved = { ...profile, occasions: next };
    setProfile(saved);
    saveProfile(saved);
  }

  if (!settings.connectors.festivals) {
    return (
      <div className="page">
        <h1>Occasions</h1>
        <p className="muted">Turn on Birthdays and festivals in Connectors.</p>
      </div>
    );
  }

  return (
    <div className="page">
      <h1>Birthdays and festivals</h1>
      <p className="muted">Saathi reminds you the day before and drafts a greeting in English, Hindi, and Gujarati. It does not send the greeting.</p>
      <section className="card">
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Name" />
        <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        <select value={kind} onChange={(e) => setKind(e.target.value as Occasion["kind"])}>
          <option value="birthday">Birthday</option>
          <option value="anniversary">Anniversary</option>
        </select>
        <button
          className="primary"
          onClick={() => {
            if (!name.trim() || !date) return;
            commit([{ id: uid("occ"), name: name.trim(), kind, date }, ...occasions]);
            setName("");
          }}
        >
          Save date
        </button>
        {occasions.map((item) => {
          const greet = greetingFor(item.name, item.kind);
          return (
            <div key={item.id} className="card">
              <strong>{item.name}</strong> · {item.kind} · {item.date}
              <p>{greet.en}</p>
              <p>{greet.hi}</p>
              <p>{greet.gu}</p>
              <button onClick={() => commit(occasions.filter((o) => o.id !== item.id))}>Delete</button>
            </div>
          );
        })}
      </section>
      <section className="card">
        <h2>Upcoming festivals</h2>
        {upcomingFestivals().slice(0, 8).map((fest) => (
          <div key={fest.id}>
            <strong>{fest.name}</strong> · {fest.date}
            <p>{fest.greetings.en}</p>
            <p>{fest.greetings.hi}</p>
            <p>{fest.greetings.gu}</p>
          </div>
        ))}
      </section>
    </div>
  );
}
