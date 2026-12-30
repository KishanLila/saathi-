import { useEffect, useState } from "react";
import { t } from "../lib/i18n";
import {
  defaultProfile,
  loadProfile,
  loadProfileFromRepo,
  saveProfile,
  syncProfileToRepo,
  type MemoryItem,
  type ProfileField,
  type ProfileState,
  type ShareMode,
} from "../lib/profile";
import { uid } from "../lib/ids";
import type { AppSettings } from "../types";

const SHARE_LABEL: Record<ShareMode, string> = {
  ai: "Share with AI",
  jobs: "Background jobs only",
  never: "Never share with AI",
};

export function AboutMeView({ settings }: { settings: AppSettings }) {
  const [profile, setProfile] = useState<ProfileState>(() => loadProfile());
  const [status, setStatus] = useState("");
  const [draftMemory, setDraftMemory] = useState("");

  useEffect(() => {
    const onChange = () => setProfile(loadProfile());
    window.addEventListener("lumen-profile", onChange);
    return () => window.removeEventListener("lumen-profile", onChange);
  }, []);

  function commit(next: ProfileState) {
    setProfile(next);
    saveProfile(next);
  }

  function patchField(id: string, partial: Partial<ProfileField>) {
    commit({ ...profile, fields: profile.fields.map((field) => (field.id === id ? { ...field, ...partial } : field)) });
  }

  function approve(id: string, text: string) {
    const memory: MemoryItem = { id: uid("mem"), text, share: "ai", createdAt: new Date().toISOString() };
    commit({
      ...profile,
      memories: [memory, ...profile.memories],
      proposals: profile.proposals.map((p) => (p.id === id ? { ...p, status: "approved", text } : p)),
    });
  }

  return (
    <div className="page">
      <h1>{t(settings.uiLang, "about")}</h1>
      <p className="muted">
        These details stay in this browser. {settings.botName} uses the ones you allow, so replies can use your name, city, and writing style.
        Sync to GitHub only as an encrypted file, and only after you set a passphrase.
      </p>
      <p className="hint">{status}</p>

      <section className="card">
        <h2>Personal details</h2>
        {profile.fields.map((field) => (
          <div key={field.id} className="profile-row">
            <label>
              Label
              <input value={field.key} onChange={(e) => patchField(field.id, { key: e.target.value })} />
            </label>
            <label>
              Value
              <input value={field.value} onChange={(e) => patchField(field.id, { value: e.target.value })} />
            </label>
            <label>
              Sharing
              <select value={field.share} onChange={(e) => patchField(field.id, { share: e.target.value as ShareMode })}>
                <option value="ai">{SHARE_LABEL.ai}</option>
                <option value="jobs">{SHARE_LABEL.jobs}</option>
                <option value="never">{SHARE_LABEL.never}</option>
              </select>
            </label>
            <button onClick={() => commit({ ...profile, fields: profile.fields.filter((f) => f.id !== field.id) })}>Remove</button>
          </div>
        ))}
        <button onClick={() => commit({ ...profile, fields: [...profile.fields, { id: uid("pf"), key: "New detail", value: "", share: "ai" }] })}>
          Add detail
        </button>
      </section>

      <section className="card">
        <h2>Free-form notes</h2>
        <textarea rows={4} value={profile.notes} onChange={(e) => commit({ ...profile, notes: e.target.value })} />
        <label>
          Sharing
          <select value={profile.notesShare} onChange={(e) => commit({ ...profile, notesShare: e.target.value as ShareMode })}>
            <option value="ai">{SHARE_LABEL.ai}</option>
            <option value="jobs">{SHARE_LABEL.jobs}</option>
            <option value="never">{SHARE_LABEL.never}</option>
          </select>
        </label>
      </section>

      <section className="card">
        <h2>Remember this?</h2>
        <p className="muted">When {settings.botName} notices a lasting fact, it asks here. Nothing is remembered until you approve it.</p>
        {profile.proposals.filter((p) => p.status === "pending").map((proposal) => (
          <ProposalCard
            key={proposal.id}
            text={proposal.text}
            onApprove={(text) => approve(proposal.id, text)}
            onReject={() => commit({ ...profile, proposals: profile.proposals.map((p) => (p.id === proposal.id ? { ...p, status: "rejected" } : p)) })}
          />
        ))}
        {!profile.proposals.some((p) => p.status === "pending") && <p className="hint">No memories waiting for approval.</p>}
      </section>

      <section className="card">
        <h2>Memory</h2>
        <label>
          Add a memory
          <input value={draftMemory} onChange={(e) => setDraftMemory(e.target.value)} placeholder="Something Saathi should remember" />
        </label>
        <button
          className="primary"
          onClick={() => {
            if (!draftMemory.trim()) return;
            commit({
              ...profile,
              memories: [{ id: uid("mem"), text: draftMemory.trim(), share: "ai", createdAt: new Date().toISOString() }, ...profile.memories],
            });
            setDraftMemory("");
          }}
        >
          Save memory
        </button>
        {profile.memories.map((memory) => (
          <div key={memory.id} className="profile-row">
            <label>
              Fact
              <input
                value={memory.text}
                onChange={(e) => commit({ ...profile, memories: profile.memories.map((m) => (m.id === memory.id ? { ...m, text: e.target.value } : m)) })}
              />
            </label>
            <label>
              Sharing
              <select
                value={memory.share}
                onChange={(e) =>
                  commit({ ...profile, memories: profile.memories.map((m) => (m.id === memory.id ? { ...m, share: e.target.value as ShareMode } : m)) })
                }
              >
                <option value="ai">{SHARE_LABEL.ai}</option>
                <option value="jobs">{SHARE_LABEL.jobs}</option>
                <option value="never">{SHARE_LABEL.never}</option>
              </select>
            </label>
            <button onClick={() => commit({ ...profile, memories: profile.memories.filter((m) => m.id !== memory.id) })}>Delete</button>
          </div>
        ))}
      </section>

      <section className="card">
        <h2>Encrypted GitHub sync</h2>
        <p className="muted">Background jobs can read About me only from an encrypted routines/profile.json. A public repo never gets a plain copy.</p>
        <div className="row-actions">
          <button
            className="primary"
            onClick={() =>
              syncProfileToRepo(settings, profile)
                .then(() => setStatus("Encrypted About me saved to the repo."))
                .catch((err) => setStatus(err instanceof Error ? err.message : String(err)))
            }
          >
            Sync encrypted copy
          </button>
          <button
            onClick={() =>
              loadProfileFromRepo(settings)
                .then((remote) => {
                  if (!remote) {
                    setStatus("No encrypted profile in the repo yet.");
                    return;
                  }
                  commit(remote);
                  setStatus("Loaded encrypted About me from the repo.");
                })
                .catch((err) => setStatus(err instanceof Error ? err.message : String(err)))
            }
          >
            Load encrypted copy
          </button>
          <button onClick={() => commit(defaultProfile())}>Reset details</button>
        </div>
      </section>
    </div>
  );
}

function ProposalCard({ text, onApprove, onReject }: { text: string; onApprove: (text: string) => void; onReject: () => void }) {
  const [value, setValue] = useState(text);
  return (
    <div className="suggestion">
      <label>
        Remember this?
        <input value={value} onChange={(e) => setValue(e.target.value)} />
      </label>
      <div className="row-actions">
        <button className="primary" onClick={() => onApprove(value.trim() || text)}>Approve</button>
        <button onClick={onReject}>No</button>
      </div>
    </div>
  );
}
