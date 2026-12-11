import type { EnvironmentId } from "@t3tools/contracts";
import { T, useGT, useMessages } from "gt-react";
import { useId, useRef, useState } from "react";

import { formatEnvironmentQueryError } from "../../state/query";
import { projectEnvironment } from "../../state/projects";
import { serverEnvironment } from "../../state/server";
import { useAtomCommand } from "../../state/use-atom-command";
import { useProjectFileQuery } from "../files/projectFilesQueryState";
import { Button } from "../ui/button";
import {
  Dialog,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogPanel,
  DialogPopup,
  DialogTitle,
} from "../ui/dialog";
import { Input } from "../ui/input";
import { Spinner } from "../ui/spinner";
import { Textarea } from "../ui/textarea";
import { Toggle, ToggleGroup } from "../ui/toggle-group";
import { toastManager } from "../ui/toast";

const SKILL_NAME = /^[a-z0-9][a-z0-9-]{0,63}$/;

const folderOf = (path: string) =>
  path.slice(0, Math.max(path.lastIndexOf("/"), path.lastIndexOf("\\")));

/** The `name:` of a SKILL.md's frontmatter, as a folder name. */
function frontmatterName(contents: string): string | null {
  const match = /^---\s*\n[\s\S]*?^name:\s*["']?([^"'\n]+)["']?\s*$/m.exec(contents);
  const name = match?.[1]
    ?.trim()
    .toLowerCase()
    .replaceAll(/[^a-z0-9-]+/g, "-");
  return name && SKILL_NAME.test(name) ? name : null;
}

function downloadText(fileName: string, contents: string) {
  const url = URL.createObjectURL(new Blob([contents], { type: "text/markdown" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.click();
  URL.revokeObjectURL(url);
}

/** Where a new skill goes: every project, or the project picked in Settings. */
function LocationChoice(props: {
  readonly value: "user" | "project";
  readonly onChange: (value: "user" | "project") => void;
  readonly projectRoot: string | null;
}) {
  const gt = useGT();
  return (
    <div className="grid gap-1.5 text-sm">
      <span className="font-medium">
        <T>Where</T>
      </span>
      <ToggleGroup
        aria-label={gt`Where the skill goes`}
        value={[props.value]}
        onValueChange={(next) => {
          if (next[0] === "user" || next[0] === "project") props.onChange(next[0]);
        }}
      >
        <Toggle value="user">{gt`All projects`}</Toggle>
        <Toggle value="project" disabled={props.projectRoot === null}>
          {gt`This project`}
        </Toggle>
      </ToggleGroup>
      <span className="font-mono text-2xs text-muted-foreground">
        {props.value === "user" || props.projectRoot === null
          ? "~/.claude/skills"
          : `${props.projectRoot}/.claude/skills`}
      </span>
    </div>
  );
}

/** Reads a skill's SKILL.md, saves edits to it, and downloads it. */
export function SkillFileDialog(props: {
  readonly environmentId: EnvironmentId;
  readonly name: string;
  readonly path: string;
  readonly editable: boolean;
  readonly onClose: () => void;
}) {
  const gt = useGT();
  const m = useMessages();
  const file = useProjectFileQuery(props.environmentId, folderOf(props.path), props.path);
  const write = useAtomCommand(projectEnvironment.writeFile, { reportFailure: false });
  const [draft, setDraft] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const contents = draft ?? file.data?.contents ?? "";
  const truncated = file.data?.truncated === true;
  const canSave = props.editable && !truncated && draft !== null && draft !== file.data?.contents;

  const save = async () => {
    setSaving(true);
    const result = await write({
      environmentId: props.environmentId,
      input: { cwd: folderOf(props.path), relativePath: "SKILL.md", contents },
    });
    setSaving(false);
    if (result._tag === "Failure") {
      toastManager.add({
        type: "error",
        title: gt`Couldn't save ${{ skill: props.name }}`,
        description: formatEnvironmentQueryError(result.cause, m),
      });
      return;
    }
    toastManager.add({ type: "success", title: gt`Saved ${{ skill: props.name }}` });
    setDraft(null);
    file.refresh();
  };

  return (
    <Dialog open onOpenChange={(open) => (open ? undefined : props.onClose())}>
      <DialogPopup className="max-w-3xl">
        <DialogHeader>
          <DialogTitle>
            <span className="font-mono">{props.name}</span>
          </DialogTitle>
          <DialogDescription>
            <span className="font-mono text-2xs">{props.path}</span>
          </DialogDescription>
        </DialogHeader>
        <DialogPanel>
          {file.data === null ? (
            file.error === null ? (
              <span className="inline-flex items-center gap-2 text-sm text-muted-foreground">
                <Spinner size="sm" tone="muted" />
                <T>Reading the skill…</T>
              </span>
            ) : (
              <p role="alert" className="text-sm text-destructive-foreground">
                {file.error}
              </p>
            )
          ) : (
            <Textarea
              aria-label={gt`Contents of ${{ skill: props.name }}`}
              size="sm"
              rows={22}
              spellCheck={false}
              readOnly={!props.editable || truncated}
              value={contents}
              onChange={(event) => setDraft(event.target.value)}
            />
          )}
          {truncated ? (
            <p className="mt-2 text-xs text-muted-foreground">
              <T>This file is too large to edit here. Open its folder to edit it.</T>
            </p>
          ) : null}
        </DialogPanel>
        <DialogFooter variant="bare">
          <Button
            variant="outline"
            disabled={file.data === null}
            onClick={() => downloadText(`${props.name}-SKILL.md`, contents)}
          >
            <T>Export</T>
          </Button>
          <Button variant="outline" onClick={props.onClose}>
            <T>Close</T>
          </Button>
          {props.editable ? (
            <Button disabled={!canSave || saving} aria-busy={saving} onClick={() => void save()}>
              <T>Save</T>
            </Button>
          ) : null}
        </DialogFooter>
      </DialogPopup>
    </Dialog>
  );
}

const TEMPLATE = (name: string) => `---
name: ${name || "my-skill"}
description: What this skill does and when the agent should use it.
---

# ${name || "my-skill"}

Steps the agent follows.
`;

/** Writes a new SKILL.md, typed here or loaded from a file. */
export function NewSkillDialog(props: {
  readonly environmentId: EnvironmentId;
  readonly projectRoot: string | null;
  readonly onClose: () => void;
  readonly onCreated: () => void;
}) {
  const gt = useGT();
  const m = useMessages();
  const formId = useId();
  const fileInput = useRef<HTMLInputElement>(null);
  const create = useAtomCommand(serverEnvironment.skillsCreate, { reportFailure: false });
  const [name, setName] = useState("");
  const [scope, setScope] = useState<"user" | "project">(
    props.projectRoot === null ? "user" : "project",
  );
  const [contents, setContents] = useState<string | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const body = contents ?? TEMPLATE(name);

  const submit = async () => {
    if (!SKILL_NAME.test(name)) {
      setFailure(gt`Use lowercase letters, digits and dashes, starting with a letter or digit.`);
      return;
    }
    setSaving(true);
    const result = await create({
      environmentId: props.environmentId,
      input: {
        scope,
        name,
        contents: body,
        ...(scope === "project" && props.projectRoot !== null ? { cwd: props.projectRoot } : {}),
      },
    });
    setSaving(false);
    if (result._tag === "Failure") {
      setFailure(formatEnvironmentQueryError(result.cause, m));
      return;
    }
    toastManager.add({
      type: "success",
      title: gt`Created ${{ skill: name }}`,
      description: result.value.path,
    });
    props.onCreated();
    props.onClose();
  };

  return (
    <Dialog open onOpenChange={(open) => (open ? undefined : props.onClose())}>
      <DialogPopup className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>
            <T>New skill</T>
          </DialogTitle>
          <DialogDescription>
            <T>Claude Code loads it from its skills folder. Other agents load their own folders.</T>
          </DialogDescription>
        </DialogHeader>
        <DialogPanel>
          <form
            id={formId}
            className="grid gap-4"
            noValidate
            onSubmit={(event) => {
              event.preventDefault();
              void submit();
            }}
          >
            <label className="grid gap-1.5 text-sm">
              <span className="font-medium">
                <T>Name</T>
              </span>
              <Input
                value={name}
                autoComplete="off"
                spellCheck={false}
                placeholder="my-skill"
                onChange={(event) => {
                  setFailure(null);
                  setName(event.target.value.trim().toLowerCase());
                }}
              />
            </label>
            <LocationChoice value={scope} onChange={setScope} projectRoot={props.projectRoot} />
            <div className="grid gap-1.5 text-sm">
              <span className="flex items-center justify-between font-medium">
                <T>SKILL.md</T>
                <Button
                  size="xs"
                  variant="ghost"
                  type="button"
                  onClick={() => fileInput.current?.click()}
                >
                  <T>Load from file…</T>
                </Button>
              </span>
              <input
                ref={fileInput}
                type="file"
                accept=".md,text/markdown,text/plain"
                className="hidden"
                onChange={async (event) => {
                  const picked = event.target.files?.[0];
                  event.target.value = "";
                  if (picked === undefined) return;
                  const text = await picked.text();
                  setContents(text);
                  const fromFile = frontmatterName(text);
                  if (fromFile !== null && name.length === 0) setName(fromFile);
                }}
              />
              <Textarea
                aria-label={gt`SKILL.md`}
                size="sm"
                rows={14}
                spellCheck={false}
                value={body}
                onChange={(event) => setContents(event.target.value)}
              />
            </div>
            {failure === null ? null : (
              <p role="alert" className="text-sm text-destructive-foreground">
                {failure}
              </p>
            )}
          </form>
        </DialogPanel>
        <DialogFooter variant="bare">
          <Button variant="outline" onClick={props.onClose}>
            <T>Cancel</T>
          </Button>
          <Button type="submit" form={formId} disabled={saving} aria-busy={saving}>
            <T>Create skill</T>
          </Button>
        </DialogFooter>
      </DialogPopup>
    </Dialog>
  );
}

/** Copies a repository's skill folders, found by their SKILL.md, into a skills folder. */
export function ImportSkillsDialog(props: {
  readonly environmentId: EnvironmentId;
  readonly projectRoot: string | null;
  readonly onClose: () => void;
  readonly onImported: () => void;
}) {
  const gt = useGT();
  const m = useMessages();
  const formId = useId();
  const importSkills = useAtomCommand(serverEnvironment.skillsImport, { reportFailure: false });
  const [repository, setRepository] = useState("");
  const [folder, setFolder] = useState("");
  const [scope, setScope] = useState<"user" | "project">(
    props.projectRoot === null ? "user" : "project",
  );
  const [failure, setFailure] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    if (repository.trim().length === 0) {
      setFailure(gt`Enter owner/repo or a Git URL.`);
      return;
    }
    setBusy(true);
    const result = await importSkills({
      environmentId: props.environmentId,
      input: {
        scope,
        repository: repository.trim(),
        ...(folder.trim().length > 0 ? { path: folder.trim() } : {}),
        ...(scope === "project" && props.projectRoot !== null ? { cwd: props.projectRoot } : {}),
      },
    });
    setBusy(false);
    if (result._tag === "Failure") {
      setFailure(formatEnvironmentQueryError(result.cause, m));
      return;
    }
    const { installed, skipped } = result.value;
    props.onImported();
    toastManager.add({
      type: installed.length > 0 ? "success" : "warning",
      title:
        installed.length > 0
          ? gt`Imported ${{ skills: installed.map((skill) => skill.name).join(", ") }}`
          : gt`No new skills imported`,
      ...(skipped.length > 0
        ? { description: gt`Already there, left as they were: ${{ skills: skipped.join(", ") }}` }
        : {}),
    });
    props.onClose();
  };

  return (
    <Dialog open onOpenChange={(open) => (open ? undefined : props.onClose())}>
      <DialogPopup className="max-w-xl">
        <DialogHeader>
          <DialogTitle>
            <T>Import skills</T>
          </DialogTitle>
          <DialogDescription>
            <T>
              Heimdall clones the repository with your Git sign-in and copies every folder with a
              SKILL.md. Skills can tell agents to run their scripts: import only ones you trust.
            </T>
          </DialogDescription>
        </DialogHeader>
        <DialogPanel>
          <form
            id={formId}
            className="grid gap-4"
            noValidate
            onSubmit={(event) => {
              event.preventDefault();
              void submit();
            }}
          >
            <label className="grid gap-1.5 text-sm">
              <span className="font-medium">
                <T>Repository</T>
              </span>
              <Input
                value={repository}
                autoComplete="off"
                spellCheck={false}
                placeholder="owner/repo"
                onChange={(event) => {
                  setFailure(null);
                  setRepository(event.target.value);
                }}
              />
            </label>
            <label className="grid gap-1.5 text-sm">
              <span className="font-medium">
                <T>Folder (optional)</T>
              </span>
              <Input
                value={folder}
                autoComplete="off"
                spellCheck={false}
                placeholder="skills"
                onChange={(event) => setFolder(event.target.value)}
              />
            </label>
            <LocationChoice value={scope} onChange={setScope} projectRoot={props.projectRoot} />
            {failure === null ? null : (
              <p role="alert" className="text-sm text-destructive-foreground">
                {failure}
              </p>
            )}
          </form>
        </DialogPanel>
        <DialogFooter variant="bare">
          <Button variant="outline" onClick={props.onClose}>
            <T>Cancel</T>
          </Button>
          <Button type="submit" form={formId} disabled={busy} aria-busy={busy}>
            {busy ? <Spinner size="sm" /> : null}
            <T>Import</T>
          </Button>
        </DialogFooter>
      </DialogPopup>
    </Dialog>
  );
}
