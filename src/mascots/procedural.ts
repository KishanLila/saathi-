import type { CharacterKind } from "./cast";

type ThreeNS = typeof import("three");

function mat(THREE: ThreeNS, color: string) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.72, metalness: 0.05, flatShading: true });
}

function box(THREE: ThreeNS, w: number, h: number, d: number, color: string, x: number, y: number, z: number) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(THREE, color));
  mesh.position.set(x, y, z);
  mesh.castShadow = false;
  return mesh;
}

export function buildProcedural(THREE: ThreeNS, kind: CharacterKind, color: string, accent: string): import("three").Group {
  const root = new THREE.Group();
  root.name = "procedural";
  if (kind === "robot") {
    root.add(box(THREE, 0.7, 0.8, 0.45, color, 0, 0.85, 0));
    root.add(box(THREE, 0.55, 0.42, 0.42, accent, 0, 1.45, 0));
    root.add(box(THREE, 0.12, 0.12, 0.08, "#1a1d22", -0.12, 1.48, 0.22));
    root.add(box(THREE, 0.12, 0.12, 0.08, "#1a1d22", 0.12, 1.48, 0.22));
    root.add(box(THREE, 0.18, 0.55, 0.18, color, -0.22, 0.28, 0));
    root.add(box(THREE, 0.18, 0.55, 0.18, color, 0.22, 0.28, 0));
    root.add(box(THREE, 0.16, 0.5, 0.16, accent, -0.48, 0.9, 0));
    root.add(box(THREE, 0.16, 0.5, 0.16, accent, 0.48, 0.9, 0));
  } else if (kind === "bird") {
    root.add(box(THREE, 0.7, 0.38, 0.42, color, 0, 0.7, 0));
    root.add(box(THREE, 0.32, 0.28, 0.32, accent, 0.38, 0.92, 0));
    root.add(box(THREE, 0.18, 0.08, 0.08, "#f0c14a", 0.58, 0.9, 0));
    root.add(box(THREE, 0.55, 0.08, 0.7, accent, -0.05, 0.78, 0.42));
    root.add(box(THREE, 0.55, 0.08, 0.7, accent, -0.05, 0.78, -0.42));
    root.add(box(THREE, 0.08, 0.28, 0.08, color, -0.08, 0.28, 0.1));
    root.add(box(THREE, 0.08, 0.28, 0.08, color, 0.08, 0.28, -0.1));
  } else {
    const bodyH = kind === "lion" ? 0.55 : 0.42;
    root.add(box(THREE, 1.05, bodyH, 0.48, color, 0, 0.62, 0));
    root.add(box(THREE, 0.42, 0.4, 0.4, accent, 0.58, 0.82, 0));
    if (kind === "lion") root.add(box(THREE, 0.55, 0.55, 0.55, "#c9842a", 0.5, 0.88, 0));
    if (kind === "cat") {
      root.add(box(THREE, 0.1, 0.18, 0.08, accent, 0.5, 1.08, 0.12));
      root.add(box(THREE, 0.1, 0.18, 0.08, accent, 0.5, 1.08, -0.12));
    }
    if (kind === "dog") root.add(box(THREE, 0.16, 0.22, 0.08, accent, 0.48, 1.02, 0.16));
    const leg = kind === "lion" ? 0.42 : 0.34;
    for (const [x, z] of [[-0.32, 0.16], [-0.32, -0.16], [0.28, 0.16], [0.28, -0.16]] as const) {
      root.add(box(THREE, 0.14, leg, 0.14, color, x, leg / 2, z));
    }
    root.add(box(THREE, 0.12, 0.12, 0.42, accent, -0.62, 0.78, 0));
  }
  return root;
}
