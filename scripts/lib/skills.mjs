import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { ROOT } from "./io.mjs";

export function parseSkillMarkdown(slug, markdown) {
  const match = String(markdown || "").match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
  const meta = {};
  let body = markdown;
  if (match) {
    for (const line of match[1].split("\n")) {
      const idx = line.indexOf(":");
      if (idx > 0) meta[line.slice(0, idx).trim()] = line.slice(idx + 1).trim();
    }
    body = match[2].trim();
  }
  return {
    slug,
    name: meta.name || slug,
    description: meta.description || "",
    enabled: meta.enabled !== "false",
    body,
  };
}

export async function loadSkills() {
  const dir = path.join(ROOT, "skills");
  let names = [];
  try {
    names = await readdir(dir);
  } catch {
    return [];
  }
  const skills = [];
  for (const slug of names) {
    try {
      const text = await readFile(path.join(dir, slug, "SKILL.md"), "utf8");
      skills.push(parseSkillMarkdown(slug, text));
    } catch {
      /* skip incomplete skill folders */
    }
  }
  return skills;
}

export function skillCatalog(skills) {
  const enabled = skills.filter((s) => s.enabled);
  if (!enabled.length) return "";
  return "Enabled skills (call load_skill before following one):\n" + enabled.map((s) => `- ${s.slug}: ${s.name} — ${s.description}`).join("\n");
}

export async function loadSkillBody(slug) {
  const skills = await loadSkills();
  const skill = skills.find((s) => s.slug === slug || s.name.toLowerCase() === String(slug).toLowerCase());
  if (!skill) return `No skill named ${slug}`;
  if (!skill.enabled) return `Skill ${skill.name} is disabled.`;
  const dir = path.join(ROOT, "skills", skill.slug);
  let extras = [];
  try {
    extras = (await readdir(dir)).filter((name) => name !== "SKILL.md");
  } catch {
    extras = [];
  }
  const parts = [`# ${skill.name}\n\n${skill.body}`];
  for (const name of extras) {
    try {
      const text = await readFile(path.join(dir, name), "utf8");
      if (text.includes("\u0000")) parts.push(`Attached file: ${name}`);
      else parts.push(`Attached file ${name}:\n${text.slice(0, 8000)}`);
    } catch {
      parts.push(`Attached file: ${name}`);
    }
  }
  return parts.join("\n\n");
}
