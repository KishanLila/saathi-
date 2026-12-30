import { useState } from "react";
import { detectLanguage, languageInstruction } from "../lib/language";
import { dueCards, loadStudy, markStudied, reviewCard, saveStudy, starterCards, type StudyState } from "../lib/study";
import { runChat } from "../providers";
import type { AppSettings } from "../types";

export function StudyView({ settings }: { settings: AppSettings }) {
  const [state, setState] = useState<StudyState>(() => loadStudy());
  const [topic, setTopic] = useState("");
  const [lesson, setLesson] = useState("");
  const [answer, setAnswer] = useState("");
  const [status, setStatus] = useState("");
  const due = dueCards(state);

  function commit(next: StudyState) {
    setState(next);
    saveStudy(next);
  }

  if (!settings.connectors.study) {
    return (
      <div className="page">
        <h1>Study</h1>
        <p className="muted">Turn on Study coach in Connectors.</p>
      </div>
    );
  }

  return (
    <div className="page">
      <h1>Study coach</h1>
      <p className="muted">Streak {state.streak} day(s). Lessons done: {state.lessonsDone}. Due cards: {due.length}.</p>
      <section className="card">
        <label>Topic<input value={topic} onChange={(e) => setTopic(e.target.value)} placeholder="Photosynthesis, GST basics, Gujarati grammar…" /></label>
        <button
          className="primary"
          onClick={() => {
            const name = topic.trim();
            if (!name) return;
            commit({ ...state, topics: [...new Set([...state.topics, name])], cards: [...starterCards(name), ...state.cards] });
            setTopic("");
          }}
        >
          Add topic
        </button>
        <p>{state.topics.join(", ") || "No topics yet."}</p>
      </section>
      <section className="card">
        <h2>Today’s lesson</h2>
        <button
          onClick={() => {
            const current = state.topics[0] || "general knowledge";
            const lang = detectLanguage(current);
            void runChat({
              settings,
              messages: [{ id: "study1", role: "user", content: `Give a short daily lesson and one quiz question about ${current}.`, createdAt: Date.now() }],
              system: `You are a study coach. ${languageInstruction(lang)} Keep the lesson short.`,
              handlers: { onText: () => {} },
            })
              .then((result) => {
                setLesson(result.text);
                commit(markStudied(state));
              })
              .catch((err) => setStatus(err instanceof Error ? err.message : String(err)));
          }}
        >
          Daily lesson and quiz
        </button>
        {lesson && <p>{lesson}</p>}
      </section>
      <section className="card">
        <h2>Spaced repetition</h2>
        {due[0] ? (
          <>
            <p><strong>{due[0].front}</strong></p>
            <input value={answer} onChange={(e) => setAnswer(e.target.value)} placeholder="Your answer" />
            <p className="hint">{answer ? due[0].back : "Answer, then mark remembered or again."}</p>
            <div className="row-actions">
              <button className="primary" onClick={() => { commit({ ...markStudied(state), cards: state.cards.map((c) => (c.id === due[0].id ? reviewCard(c, true) : c)) }); setAnswer(""); }}>Remembered</button>
              <button onClick={() => { commit({ ...state, cards: state.cards.map((c) => (c.id === due[0].id ? reviewCard(c, false) : c)) }); setAnswer(""); }}>Again</button>
            </div>
          </>
        ) : (
          <p className="hint">No cards due.</p>
        )}
      </section>
      <p className="hint">{status}</p>
    </div>
  );
}
