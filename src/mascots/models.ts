import type { CharacterMood, HelperId } from "./cast";

export interface ModelSpec {
  file: string;
  yaw: number;
  boost: number;
  clips: Partial<Record<CharacterMood, string>>;
}

export const MODEL_SPECS: Record<HelperId, ModelSpec> = {
  nova: {
    file: "nova.glb",
    yaw: Math.PI / 2,
    boost: 1,
    clips: {
      idle: "Robot_Idle",
      walk: "Robot_Walking",
      run: "Robot_Running",
      wave: "Robot_Wave",
      talk: "Robot_Idle",
      think: "Robot_No",
      listen: "Robot_Idle",
      happy: "Robot_Dance",
      sleep: "Robot_Sitting",
    },
  },
  bolt: {
    file: "bolt.glb",
    yaw: Math.PI / 2,
    boost: 1,
    clips: {
      idle: "Idle",
      walk: "Walk",
      run: "Run",
      wave: "Roar",
      talk: "Idle",
      think: "Idle",
      listen: "Idle",
      happy: "Roar",
      sleep: "Idle",
    },
  },
  mailo: {
    file: "mailo.glb",
    yaw: Math.PI / 2,
    boost: 1,
    clips: {
      idle: "Idle",
      walk: "Walk",
      run: "Gallop",
      wave: "Idle_2",
      talk: "Idle",
      think: "Idle_2_HeadLow",
      listen: "Idle_2",
      happy: "Jump_ToIdle",
      sleep: "Idle_2_HeadLow",
    },
  },
  tika: {
    file: "tika.glb",
    yaw: 0,
    boost: 1.15,
    clips: {
      idle: "Idle",
      walk: "Walking",
      run: "Walking",
      wave: "Idle",
      talk: "Idle",
      think: "Idle",
      listen: "Idle",
      happy: "Walking",
      sleep: "Idle",
    },
  },
  scout: {
    file: "scout.glb",
    yaw: Math.PI / 2,
    boost: 1.25,
    clips: {
      idle: "Idle",
      walk: "Flying",
      run: "Flying",
      wave: "Idle",
      talk: "Idle",
      think: "Idle",
      listen: "Idle",
      happy: "Flying",
      sleep: "Idle",
    },
  },
};

export function modelUrl(file: string): string {
  return new URL(`models/${file}`, document.baseURI).href;
}
