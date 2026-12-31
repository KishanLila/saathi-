import { useState } from "react";
import { speakText, stopSpeaking } from "../lib/voice";
import { stepSpeech, type GuideState } from "../lib/guide";
import type { AppSettings } from "../types";

export function GuideCard({
  guide,
  settings,
  onChange,
  onStuck,
}: {
  guide: GuideState;
  settings: AppSettings;
  onChange: (next: GuideState) => void;
  onStuck: (note: string, image?: string) => void;
}) {
  const [stuckOpen, setStuckOpen] = useState(false);
  const [note, setNote] = useState("");
  const [shot, setShot] = useState("");
  const [speaking, setSpeaking] = useState(false);
  const step = guide.steps[guide.index];
  const total = guide.steps.length;
  const finished = guide.done.every(Boolean);

  function patch(partial: Partial<GuideState>) {
    onChange({ ...guide, ...partial });
  }

  async function readAloud() {
    if (speaking) {
      stopSpeaking();
      setSpeaking(false);
      return;
    }
    setSpeaking(true);
    await speakText(stepSpeech(guide), settings);
    setSpeaking(false);
  }

  function markDone() {
    const done = guide.done.map((value, i) => (i === guide.index ? true : value));
    const nextIndex = Math.min(guide.index + 1, total - 1);
    patch({ done, index: done.every(Boolean) ? guide.index : nextIndex });
  }

  return (
    <section className="guide-card" aria-label={guide.title}>
      <header className="guide-head">
        <strong>{guide.title}</strong>
        <span className="guide-progress">Step {Math.min(guide.index + 1, total)} of {total}</span>
      </header>
      <div className="guide-bar" aria-hidden="true"><span style={{ width: `${((guide.index + (guide.done[guide.index] ? 1 : 0)) / total) * 100}%` }} /></div>
      {guide.showAll ? (
        <ol className="guide-all">
          {guide.steps.map((item, i) => (
            <li key={`${item.title}-${i}`} className={i === guide.index ? "on" : ""}>
              <button type="button" onClick={() => patch({ index: i, showAll: false })}>
                <strong>{item.title}</strong>
                <span>{item.instruction}</span>
              </button>
            </li>
          ))}
        </ol>
      ) : step ? (
        <div className="guide-step">
          <h2>{step.title}</h2>
          <p>{step.instruction}</p>
          {step.tip && <p className="guide-tip">Tip: {step.tip}</p>}
          {step.warning && <p className="guide-warning">Warning: {step.warning}</p>}
          {step.check && <p className="guide-check">{step.check}</p>}
          {step.link && (
            <a className="guide-link" href={step.link.url} target={step.link.url.startsWith("http") ? "_blank" : undefined} rel="noreferrer">
              {step.link.label}
            </a>
          )}
        </div>
      ) : null}
      {finished && <p className="guide-done">All steps done.</p>}
      <div className="guide-actions">
        <button type="button" onClick={() => patch({ index: Math.max(0, guide.index - 1) })} disabled={guide.index === 0}>Back</button>
        <button type="button" className="primary" onClick={() => patch({ index: Math.min(total - 1, guide.index + 1) })} disabled={guide.index >= total - 1}>Next</button>
        <button type="button" onClick={markDone}>Done ✓</button>
        <button type="button" onClick={() => setStuckOpen((open) => !open)}>I'm stuck</button>
      </div>
      <div className="guide-actions">
        <button type="button" onClick={() => patch({ showAll: !guide.showAll })}>{guide.showAll ? "Show one step" : "Show all steps"}</button>
        <button type="button" onClick={() => void readAloud()}>{speaking ? "Stop reading" : "Read aloud"}</button>
      </div>
      {stuckOpen && (
        <form
          className="guide-stuck"
          onSubmit={(event) => {
            event.preventDefault();
            onStuck(note.trim() || "I am stuck on this step.", shot || undefined);
            setStuckOpen(false);
            setNote("");
            setShot("");
          }}
        >
          <label>
            What do you see?
            <textarea value={note} onChange={(event) => setNote(event.target.value)} rows={3} placeholder="Tell Saathi what is on the screen" />
          </label>
          <div className="guide-actions">
            <label className="guide-file">
              Attach screenshot
              <input
                type="file"
                accept="image/*"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (!file) return;
                  const reader = new FileReader();
                  reader.onload = () => setShot(String(reader.result || ""));
                  reader.readAsDataURL(file);
                }}
              />
            </label>
            <a href="#/point-chat">Point and Chat</a>
            <button
              type="button"
              onClick={() => {
                location.hash = "#/overlay-setup";
              }}
            >
              Screen helper
            </button>
          </div>
          {shot && <img className="attach" src={shot} alt="Stuck screenshot" />}
          <button className="primary" type="submit">Adapt the next steps</button>
        </form>
      )}
    </section>
  );
}
