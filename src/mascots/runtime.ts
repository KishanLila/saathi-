import { helperById, type CharacterMood, type Helper } from "./cast";
import { MODEL_SPECS, modelUrl } from "./models";
import { FRAME_MS } from "./perf";
import { buildProcedural } from "./procedural";

type ThreeNS = typeof import("three");
type GltfModule = typeof import("three/addons/loaders/GLTFLoader.js");

export interface ActorPose {
  id: string;
  x: number;
  y: number;
  dir: 1 | -1;
  mood: CharacterMood;
  scale?: number;
}

interface LoadedActor {
  helper: Helper;
  root: import("three").Group;
  mixer: import("three").AnimationMixer | null;
  clips: import("three").AnimationClip[];
  action: import("three").AnimationAction | null;
  mood: CharacterMood;
  head: import("three").Object3D | null;
  baseY: number;
}

let threeReady: Promise<{ THREE: ThreeNS; GLTFLoader: GltfModule["GLTFLoader"]; MeshoptDecoder: { ready: Promise<void> } }> | null = null;
const modelCache = new Map<string, Promise<import("three").Object3D>>();

async function loadThree() {
  if (!threeReady) {
    threeReady = Promise.all([
      import("three"),
      import("three/addons/loaders/GLTFLoader.js"),
      import("three/addons/libs/meshopt_decoder.module.js"),
    ]).then(([THREE, gltf, meshopt]) => ({
      THREE,
      GLTFLoader: gltf.GLTFLoader,
      MeshoptDecoder: meshopt.MeshoptDecoder as { ready: Promise<void> },
    }));
  }
  return threeReady;
}

function findClip(clips: import("three").AnimationClip[], name: string | undefined) {
  if (!name) return undefined;
  const want = name.toLowerCase();
  return (
    clips.find((clip) => clip.name.toLowerCase() === want) ||
    clips.find((clip) => clip.name.toLowerCase().endsWith(want) || clip.name.toLowerCase().includes(`|${want}`) || clip.name.toLowerCase().endsWith(`_${want}`))
  );
}

function findHead(root: import("three").Object3D) {
  let found: import("three").Object3D | null = null;
  root.traverse((node) => {
    if (found) return;
    if (/head|neck/i.test(node.name)) found = node;
  });
  return found;
}

async function loadModel(helper: Helper): Promise<import("three").Object3D> {
  const spec = MODEL_SPECS[helper.id];
  const cached = modelCache.get(helper.id);
  if (cached) return cached;
  const pending = (async () => {
    const { THREE, GLTFLoader, MeshoptDecoder } = await loadThree();
    await MeshoptDecoder.ready;
    const loader = new GLTFLoader();
    loader.setMeshoptDecoder(MeshoptDecoder as never);
    try {
      const gltf = await loader.loadAsync(modelUrl(spec.file));
      const holder = new THREE.Group();
      holder.add(gltf.scene);
      holder.userData.clips = gltf.animations;
      holder.userData.boost = spec.boost;
      return holder;
    } catch {
      const fallback = buildProcedural(THREE, helper.kind, helper.color, helper.accent);
      fallback.userData.clips = [];
      return fallback;
    }
  })();
  modelCache.set(helper.id, pending);
  return pending;
}

async function cloneModel(source: import("three").Object3D) {
  const { THREE } = await loadThree();
  const { clone } = await import("three/addons/utils/SkeletonUtils.js");
  const copy = clone(source);
  copy.userData.clips = source.userData.clips;
  const boost = typeof source.userData.boost === "number" ? source.userData.boost : 1;
  copy.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(copy, true);
  const size = box.getSize(new THREE.Vector3());
  const height = Math.max(size.y, 0.001);
  copy.scale.setScalar((1.55 / height) * boost);
  copy.updateMatrixWorld(true);
  const fitted = new THREE.Box3().setFromObject(copy, true);
  const pivot = new THREE.Group();
  pivot.add(copy);
  pivot.position.y -= fitted.min.y;
  pivot.position.x -= (fitted.min.x + fitted.max.x) / 2;
  pivot.position.z -= (fitted.min.z + fitted.max.z) / 2;
  pivot.userData.clips = copy.userData.clips;
  return pivot;
}

export async function createActor(helperId: string): Promise<LoadedActor> {
  const helper = helperById(helperId);
  const { THREE } = await loadThree();
  const model = await cloneModel(await loadModel(helper));
  const root = new THREE.Group();
  root.add(model);
  const clips = (model.userData.clips as import("three").AnimationClip[] | undefined) || [];
  const mixer = clips.length ? new THREE.AnimationMixer(model) : null;
  return {
    helper,
    root,
    mixer,
    clips,
    action: null,
    mood: "idle",
    head: findHead(model),
    baseY: 0,
  };
}

export function playMood(actor: LoadedActor, mood: CharacterMood) {
  if (actor.mood === mood && actor.action) return;
  actor.mood = mood;
  if (!actor.mixer) return;
  const spec = MODEL_SPECS[actor.helper.id];
  const clip = findClip(actor.clips, spec.clips[mood]) || findClip(actor.clips, spec.clips.idle) || actor.clips[0];
  if (!clip) return;
  const next = actor.mixer.clipAction(clip);
  next.reset();
  const once = mood === "wave" || mood === "happy";
  next.setLoop(once ? 2200 : 2201, once ? 1 : Infinity);
  next.clampWhenFinished = once;
  if (mood === "run") next.timeScale = 1.45;
  else if (mood === "sleep") next.timeScale = 0.35;
  else next.timeScale = 1;
  if (actor.action && actor.action !== next) actor.action.crossFadeTo(next, 0.18, false);
  next.play();
  actor.action = next;
}

export function applyPose(actor: LoadedActor, pose: ActorPose, time: number) {
  const spec = MODEL_SPECS[actor.helper.id];
  const face = pose.dir === 1 ? spec.yaw : spec.yaw + Math.PI;
  actor.root.rotation.y = face;
  actor.root.position.set(pose.x, pose.y, 0);
  const bob = pose.mood === "talk" ? Math.sin(time * 10) * 0.04 : pose.mood === "listen" ? Math.sin(time * 4) * 0.02 : 0;
  actor.root.position.y += bob;
  if (pose.mood === "sleep") actor.root.rotation.z = 0.18;
  else if (pose.mood === "think") actor.root.rotation.z = -0.08;
  else actor.root.rotation.z = 0;
  if (!actor.mixer && (pose.mood === "walk" || pose.mood === "run")) {
    actor.root.position.y += Math.abs(Math.sin(time * 8)) * 0.06;
  }
  if (pose.mood === "wave" || pose.mood === "happy") {
    actor.root.rotation.z = Math.sin(time * 8) * 0.08;
  }
}

export function updateActor(actor: LoadedActor, dt: number) {
  actor.mixer?.update(dt);
}

export async function createStage(canvas: HTMLCanvasElement, alpha = true, bright = false) {
  const { THREE } = await loadThree();
  const renderer = new THREE.WebGLRenderer({ canvas, alpha, antialias: true, powerPreference: "low-power", premultipliedAlpha: false });
  if (!renderer.getContext()) throw new Error("WebGL is not available");
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.setClearColor(0x000000, 0);
  canvas.style.background = "transparent";
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xfff6e8, 0x6a5a48, bright ? 1.85 : 1.15));
  const key = new THREE.DirectionalLight(0xffffff, bright ? 1.7 : 1.05);
  key.position.set(2.2, 4, 3);
  scene.add(key);
  if (bright) {
    const fill = new THREE.DirectionalLight(0xfff1d6, 0.7);
    fill.position.set(-2.4, 1.6, 2.2);
    scene.add(fill);
  }
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, -800, 800);
  camera.position.set(0, 0, 8);
  return { THREE, renderer, scene, camera };
}

export function resizeStage(
  stage: Awaited<ReturnType<typeof createStage>>,
  width: number,
  height: number,
) {
  stage.renderer.setSize(width, height, false);
  stage.camera.left = -width / 2;
  stage.camera.right = width / 2;
  stage.camera.top = height / 2;
  stage.camera.bottom = -height / 2;
  stage.camera.updateProjectionMatrix();
}

export function screenToWorld(width: number, height: number, x: number, y: number) {
  return { x: x - width / 2, y: height / 2 - y };
}

export function startFrameLoop(draw: (dt: number, time: number) => void): () => void {
  let frame = 0;
  let last = performance.now();
  let alive = true;
  const loop = (now: number) => {
    if (!alive) return;
    frame = requestAnimationFrame(loop);
    const elapsed = now - last;
    if (elapsed < FRAME_MS) return;
    const dt = Math.min(0.05, elapsed / 1000);
    last = now;
    draw(dt, now / 1000);
  };
  frame = requestAnimationFrame(loop);
  return () => {
    alive = false;
    cancelAnimationFrame(frame);
  };
}
