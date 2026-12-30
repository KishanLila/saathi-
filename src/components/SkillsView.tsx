import { useEffect, useState } from "react";
import { deleteRepoFile, getFile, listDir, putBinary, putFile } from "../lib/github";
import { addLibraryFile } from "../lib/library";
import { t } from "../lib/i18n";
import { loadSkillCache, parseSkillMarkdown, saveSkillCache, slugify, STARTER_SKILLS, toSkillMarkdown, type Skill } from "../lib/skills";
import { offerUndo } from "../lib/undo";
import type { AppSettings } from "../types";

export function SkillsView({ settings }: { settings: AppSettings }) {
  const [skills, setSkills] = useState<Skill[]>(() => loadSkillCache());
  const [editing, setEditing] = useState<Skill | null>(null);
  const [status, setStatus] = useState("");

  useEffect(() => {
    saveSkillCache(skills);
  }, [skills]);

  async function syncFromRepo() {
    if (!settings.githubOwner || !settings.githubRepo) {
      setStatus("Add the GitHub repo in Settings to sync skills.");
      return;
    }
    try {
      const dirs = await listDir(settings, "skills");
      const loaded: Skill[] = [];
      for (const dir of dirs.filter((d) => d.type === "dir")) {
        const file = await getFile(settings, `skills/${dir.name}/SKILL.md`);
        if (!file) continue;
        const skill = parseSkillMarkdown(dir.name, file.text);
        const extras = await listDir(settings, `skills/${dir.name}`);
        skill.files = extras.filter((f) => f.name !== "SKILL.md").map((f) => ({ name: f.name, path: f.path }));
        loaded.push(skill);
      }
      if (loaded.length) {
        setSkills(loaded);
        setStatus(`Loaded ${loaded.length} skills from the repo.`);
      }
    } catch (err) {
      setStatus(err instanceof Error ? err.message : String(err));
    }
  }

  useEffect(() => {
    void syncFromRepo();
    // load once for the current repo
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settings.githubOwner, settings.githubRepo, settings.githubBranch]);

  async function persist(skill: Skill) {
    const next = [skill, ...skills.filter((s) => s.slug !== skill.slug)];
    setSkills(next);
    setEditing(null);
    if (settings.githubToken) {
      await putFile(settings, `skills/${skill.slug}/SKILL.md`, toSkillMarkdown(skill), `Update skill ${skill.slug}`);
      setStatus("Skill saved to the repo.");
    } else {
      setStatus("Skill saved in this browser. Add a GitHub token to sync it for background jobs.");
    }
  }

  async function remove(skill: Skill) {
    if (!confirm(`Delete “${skill.name}”? You can undo this from the snackbar.`)) return;
    const previous = skills;
    setSkills(skills.filter((s) => s.slug !== skill.slug));
    saveSkillCache(skills.filter((s) => s.slug !== skill.slug));
    if (settings.githubToken) await deleteRepoFile(settings, `skills/${skill.slug}/SKILL.md`, `Delete skill ${skill.slug}`).catch((e) => setStatus(String(e.message || e)));
    offerUndo("Skill deleted", () => {
      setSkills(previous);
      saveSkillCache(previous);
    });
  }

  function exportSkill(skill: Skill) {
    const blob = new Blob([toSkillMarkdown(skill)], { type: "text/markdown" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${skill.slug}.SKILL.md`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function importSkill(file: File) {
    const text = await file.text();
    const skill = parseSkillMarkdown(slugify(file.name.replace(/\.md$/i, "")), text);
    await persist(skill);
  }

  async function restoreStarters() {
    const next = STARTER_SKILLS.map((s) => ({ ...s, files: [...s.files] }));
    setSkills(next);
    if (settings.githubToken) {
      for (const skill of next) {
        await putFile(settings, `skills/${skill.slug}/SKILL.md`, toSkillMarkdown(skill), `Restore skill ${skill.slug}`);
      }
      setStatus("Starter skills saved to the repo.");
    }
  }

  async function attach(skill: Skill, file: File) {
    const stored = await addLibraryFile(file, { name: file.name, folder: `Skills/${skill.slug}`, source: "skill" });
    let path = stored.id;
    if (settings.githubToken) {
      const bytes = new Uint8Array(await file.arrayBuffer());
      path = `skills/${skill.slug}/${file.name.replace(/[^\w.-]+/g, "_")}`;
      await putBinary(settings, path, bytes, `Attach ${file.name} to skill ${skill.slug}`);
    }
    const next = { ...skill, files: [...skill.files, { name: stored.name, path }] };
    await persist(next);
  }

  return (
    <div className="page">
      <h1>{t(settings.uiLang, "skills")}</h1>
      <p className="muted">Skills are reusable instructions. The assistant sees each enabled skill’s name and description, then loads the full text when it is relevant.</p>
      <div className="row-actions">
        <button className="primary" onClick={() => setEditing({ slug: "", name: "", description: "", enabled: true, body: "", files: [] })}>
          New skill
        </button>
        <button onClick={() => void restoreStarters()}>Restore starter skills</button>
        <button onClick={() => void syncFromRepo()}>Sync from GitHub</button>
        <label className="file-btn">
          Import
          <input type="file" accept=".md,text/markdown" hidden onChange={(e) => e.target.files?.[0] && void importSkill(e.target.files[0])} />
        </label>
      </div>
      <p className="hint">{status}</p>
      {editing && (
        <section className="card">
          <label>Name<input value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value, slug: editing.slug || slugify(e.target.value) })} /></label>
          <label>When to use<textarea rows={2} value={editing.description} onChange={(e) => setEditing({ ...editing, description: e.target.value })} /></label>
          <label>Instructions<textarea rows={8} value={editing.body} onChange={(e) => setEditing({ ...editing, body: e.target.value })} /></label>
          <label className="check"><input type="checkbox" checked={editing.enabled} onChange={(e) => setEditing({ ...editing, enabled: e.target.checked })} /> Enabled</label>
          <button className="primary" onClick={() => void persist({ ...editing, slug: editing.slug || slugify(editing.name) })}>Save skill</button>
          <button onClick={() => setEditing(null)}>Cancel</button>
        </section>
      )}
      {skills.map((skill) => (
        <section key={skill.slug} className="card skill-card">
          <div className="skill-head">
            <div>
              <strong>{skill.name}</strong>
              <p className="muted">{skill.description}</p>
            </div>
            <label className="check">
              <input
                type="checkbox"
                checked={skill.enabled}
                onChange={(e) => void persist({ ...skill, enabled: e.target.checked })}
              />
              On
            </label>
          </div>
          <p className="hint">{skill.files.length ? `${skill.files.length} attached file(s)` : "No attached files"}</p>
          <div className="row-actions">
            <button onClick={() => setEditing(skill)}>Edit</button>
            <button onClick={() => exportSkill(skill)}>Export</button>
            <label className="file-btn">
              Attach file
              <input type="file" hidden onChange={(e) => e.target.files?.[0] && void attach(skill, e.target.files[0])} />
            </label>
            <button onClick={() => void remove(skill)}>Delete</button>
          </div>
        </section>
      ))}
    </div>
  );
}
