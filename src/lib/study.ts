export interface StudyCard {
  id: string;
  topic: string;
  front: string;
  back: string;
  dueAt: string;
  intervalDays: number;
  ease: number;
}

export interface StudyState {
  topics: string[];
  cards: StudyCard[];
  streak: number;
  lastStudyDate: string;
  lessonsDone: number;
}

const KEY = "lumen.study.v1";

export function loadStudy(): StudyState {
  try {
    const parsed = JSON.parse(localStorage.getItem(KEY) || "null") as StudyState | null;
    if (parsed) return parsed;
  } catch {
    /* fresh */
  }
  return { topics: [], cards: [], streak: 0, lastStudyDate: "", lessonsDone: 0 };
}

export function saveStudy(state: StudyState): void {
  localStorage.setItem(KEY, JSON.stringify(state));
}

export function todayIst(now = new Date()): string {
  return now.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
}

export function markStudied(state: StudyState, now = new Date()): StudyState {
  const today = todayIst(now);
  if (state.lastStudyDate === today) return state;
  const yesterday = new Date(now.getTime() - 86400000).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
  return { ...state, lastStudyDate: today, streak: state.lastStudyDate === yesterday ? state.streak + 1 : 1, lessonsDone: state.lessonsDone + 1 };
}

export function reviewCard(card: StudyCard, remembered: boolean, now = new Date()): StudyCard {
  const ease = Math.max(1.3, card.ease + (remembered ? 0.1 : -0.2));
  const intervalDays = remembered ? Math.max(1, Math.round((card.intervalDays || 1) * ease)) : 1;
  const due = new Date(now.getTime() + intervalDays * 86400000);
  return { ...card, ease, intervalDays, dueAt: due.toISOString() };
}

export function dueCards(state: StudyState, now = new Date()): StudyCard[] {
  return state.cards.filter((card) => new Date(card.dueAt) <= now);
}

export function starterCards(topic: string): StudyCard[] {
  const now = new Date().toISOString();
  return [
    { id: `${topic}-1`, topic, front: `What is one key idea in ${topic}?`, back: `Write the idea in your own words, then check a trusted source.`, dueAt: now, intervalDays: 1, ease: 2.3 },
    { id: `${topic}-2`, topic, front: `Give one example of ${topic}.`, back: `A short example you can explain without notes.`, dueAt: now, intervalDays: 1, ease: 2.3 },
  ];
}
