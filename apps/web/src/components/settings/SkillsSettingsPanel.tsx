import {
  AuthFilesystemWriteScope,
  AuthSettingsWriteScope,
  type AgentToolsSkill,
  type EnvironmentId,
} from "@t3tools/contracts";
import { useAtomValue } from "@effect/atom-react";
import { T, useGT, useMessages } from "gt-react";
import { DownloadIcon, FileTextIcon, FolderOpenIcon, PlusIcon } from "lucide-react";
import { useState } from "react";

import { formatEnvironmentQueryError, useEnvironmentQuery } from "../../state/query";
import { serverEnvironment } from "../../state/server";
import { useEnvironmentScope } from "../../state/session";
import { shellEnvironment } from "../../state/shell";
import { useAtomCommand } from "../../state/use-atom-command";
import { ProviderInstanceIcon } from "../chat/ProviderInstanceIcon";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Spinner } from "../ui/spinner";
import { Switch } from "../ui/switch";
import { toastManager } from "../ui/toast";
import { SettingsPageContainer, SettingsRow, SettingsSection } from "./settingsLayout";
import { useSettingsScope } from "./SettingsScopeContext";
import { ImportSkillsDialog, NewSkillDialog, SkillFileDialog } from "./SkillDialogs";

/** Plugin and built-in skills belong to their package: reading them is fine, editing is not. */
const EDITABLE_SCOPES = new Set(["user", "project"]);

/** Settings → Skills: every skill the environment's agents found, and which ones they may load. */
export function SkillsSettingsPanel() {
  const gt = useGT();
  const { environment } = useSettingsScope();
  if (environment === null) {
    return (
      <SettingsPageContainer>
        <SettingsSection id="skills" title={gt`Skills`}>
          {null}
        </SettingsSection>
      </SettingsPageContainer>
    );
  }
  return (
    <SkillsSection key={environment.environmentId} environmentId={environment.environmentId} />
  );
}

function SkillsSection({ environmentId }: { readonly environmentId: EnvironmentId }) {
  const gt = useGT();
  const m = useMessages();
  const { scope } = useSettingsScope();
  const [query, setQuery] = useState("");
  const settings = useAtomValue(serverEnvironment.settingsValueAtom(environmentId));
  const providers = useAtomValue(serverEnvironment.providersValueAtom(environmentId)) ?? [];
  const projectScoped = scope.kind === "project" || scope.kind === "checkout";
  // Project settings name one project per environment; its folder holds the project's own skills.
  const project = projectScoped
    ? scope.members.find((member) => member.environmentId === environmentId)
    : undefined;
  const list = useEnvironmentQuery(
    serverEnvironment.toolsList({
      environmentId,
      input: project === undefined ? {} : { projectId: project.id },
    }),
    m,
  );
  const save = useAtomCommand(serverEnvironment.updateSettings, { reportFailure: false });
  const openInEditor = useAtomCommand(shellEnvironment.openInEditor, { reportFailure: false });
  const canWriteSettings = useEnvironmentScope(environmentId, AuthSettingsWriteScope);
  const canWriteFiles = useEnvironmentScope(environmentId, AuthFilesystemWriteScope);
  const canEdit =
    canWriteSettings && settings !== null && (!projectScoped || project !== undefined);
  const editNote = !canWriteSettings
    ? gt`This connection lacks permission to change settings on the selected environment.`
    : projectScoped
      ? gt`Switches here apply to this project only. Select All projects to change them everywhere.`
      : null;
  const [dialog, setDialog] = useState<
    | { readonly kind: "new" }
    | { readonly kind: "import" }
    | { readonly kind: "file"; readonly skill: AgentToolsSkill; readonly path: string }
    | null
  >(null);
  const projectRoot = project?.workspaceRoot ?? null;

  const needle = query.trim().toLowerCase();
  const skills = (list.data?.skills ?? []).filter(
    (skill) =>
      needle.length === 0 ||
      skill.name.toLowerCase().includes(needle) ||
      (skill.description?.toLowerCase().includes(needle) ?? false),
  );

  const setEnabled = async (skill: AgentToolsSkill, enabled: boolean) => {
    const current = settings?.disabledSkills ?? [];
    const lowered = skill.name.toLowerCase();
    const others = current.filter((name) => name.toLowerCase() !== lowered);
    // A project override stores the whole entry, so the project's other overrides ride along.
    const entry =
      project === undefined ? undefined : settings?.projectSettingsOverrides[project.id];
    // A project switch matching the environment's needs no override, so none is kept.
    const { [skill.name]: _previous, ...otherOverrides } = entry?.disabledSkills ?? {};
    const projectSkills =
      enabled === !current.some((name) => name.toLowerCase() === lowered)
        ? otherOverrides
        : { ...otherOverrides, [skill.name]: !enabled };
    const { disabledSkills: _skills, ...entryRest } = entry ?? {};
    const nextEntry =
      Object.keys(projectSkills).length > 0
        ? { ...entryRest, disabledSkills: projectSkills }
        : entryRest;
    const result = await save({
      environmentId,
      input: {
        patch:
          project === undefined
            ? { disabledSkills: enabled ? others : [...others, skill.name] }
            : {
                // An override left with nothing in it is removed rather than stored empty.
                projectSettingsOverrides: {
                  [project.id]: Object.keys(nextEntry).length > 0 ? nextEntry : null,
                },
              },
      },
    });
    if (result._tag === "Failure") {
      toastManager.add({
        type: "error",
        title: gt`Couldn't change ${{ skill: skill.name }}`,
        description: formatEnvironmentQueryError(result.cause, m),
      });
    }
  };

  const providerOf = (instanceId: string) =>
    providers.find((provider) => provider.instanceId === instanceId);

  return (
    <SettingsPageContainer>
      <SettingsSection
        id="skills"
        title={gt`Skills`}
        description={gt`Skills your agents found in their own folders and in this machine's projects. Turned off, agents don't load them. Restart a thread's agent to pick up changes.`}
        headerAction={
          <span className="inline-flex items-center gap-2">
            <Input
              size="sm"
              type="search"
              className="w-40"
              aria-label={gt`Search skills`}
              placeholder={gt`Search skills`}
              value={query}
              onValueChange={setQuery}
            />
            <Button
              size="sm"
              variant="outline"
              disabled={!canWriteFiles}
              onClick={() => setDialog({ kind: "import" })}
            >
              <DownloadIcon aria-hidden />
              <T>Import</T>
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={!canWriteFiles}
              onClick={() => setDialog({ kind: "new" })}
            >
              <PlusIcon aria-hidden />
              <T>New skill</T>
            </Button>
          </span>
        }
      >
        {editNote === null ? null : (
          <p className="px-4 py-2 text-xs text-muted-foreground">{editNote}</p>
        )}
        {list.data === null ? (
          list.error === null ? (
            <SettingsRow
              role="status"
              title={
                <span className="inline-flex items-center gap-2">
                  <Spinner size="sm" tone="muted" />
                  <T>Looking for skills…</T>
                </span>
              }
            />
          ) : (
            <SettingsRow
              title={gt`Couldn't list skills`}
              description={<span role="alert">{list.error}</span>}
            />
          )
        ) : skills.length === 0 ? (
          <SettingsRow
            title={needle.length === 0 ? gt`No skills found` : gt`No skills match your search`}
          />
        ) : (
          skills.map((skill) => {
            const path = skill.paths?.[0];
            return (
              <SettingsRow
                key={skill.name}
                title={
                  <span className="inline-flex min-w-0 items-center gap-2">
                    <span className="truncate font-mono">{skill.name}</span>
                    {skill.scope === undefined ? null : (
                      <Badge size="sm" variant={skill.scope === "project" ? "info" : "outline"}>
                        {skill.scope === "project"
                          ? gt({ context: "skill found in the project's folder" })`Project`
                          : skill.scope === "user"
                            ? gt({
                                context: "skill found in the user's folder, for every project",
                              })`Global`
                            : skill.scope === "plugin"
                              ? gt({ context: "skill that comes with a plugin" })`Plugin`
                              : gt({ context: "skill that comes with the agent" })`Built in`}
                      </Badge>
                    )}
                    <span aria-hidden className="inline-flex shrink-0 items-center gap-1">
                      {skill.providers.map((instanceId) => {
                        const provider = providerOf(instanceId);
                        return provider === undefined ? null : (
                          <ProviderInstanceIcon
                            key={instanceId}
                            driverKind={provider.driver}
                            displayName={provider.displayName ?? provider.driver}
                            badgeContent="none"
                            iconClassName="size-3.5"
                          />
                        );
                      })}
                    </span>
                  </span>
                }
                description={
                  <span className="flex min-w-0 flex-col gap-0.5">
                    {skill.description === undefined ? null : (
                      <span className="line-clamp-2">{skill.description}</span>
                    )}
                    {path === undefined ? null : (
                      <span className="truncate font-mono text-2xs">{path}</span>
                    )}
                  </span>
                }
                control={
                  <span className="inline-flex items-center gap-2">
                    {path === undefined ? null : (
                      <Button
                        size="icon-sm"
                        variant="ghost"
                        aria-label={gt`Read ${{ skill: skill.name }}`}
                        onClick={() => setDialog({ kind: "file", skill, path })}
                      >
                        <FileTextIcon aria-hidden />
                      </Button>
                    )}
                    {path === undefined ? null : (
                      <Button
                        size="icon-sm"
                        variant="ghost"
                        aria-label={gt`Show ${{ skill: skill.name }} in its folder`}
                        onClick={() =>
                          void openInEditor({
                            environmentId,
                            input: { cwd: path, editor: "file-manager", reveal: true },
                          })
                        }
                      >
                        <FolderOpenIcon aria-hidden />
                      </Button>
                    )}
                    <Switch
                      checked={projectScoped ? skill.enabled : skill.settingsEnabled}
                      disabled={!canEdit}
                      onCheckedChange={(checked) => void setEnabled(skill, Boolean(checked))}
                      aria-label={gt`Use ${{ skill: skill.name }}`}
                    />
                  </span>
                }
              />
            );
          })
        )}
      </SettingsSection>
      {dialog?.kind === "new" ? (
        <NewSkillDialog
          environmentId={environmentId}
          projectRoot={projectRoot}
          onClose={() => setDialog(null)}
          onCreated={list.refresh}
        />
      ) : dialog?.kind === "import" ? (
        <ImportSkillsDialog
          environmentId={environmentId}
          projectRoot={projectRoot}
          onClose={() => setDialog(null)}
          onImported={list.refresh}
        />
      ) : dialog?.kind === "file" ? (
        <SkillFileDialog
          environmentId={environmentId}
          name={dialog.skill.name}
          path={dialog.path}
          editable={canWriteFiles && EDITABLE_SCOPES.has(dialog.skill.scope ?? "user")}
          onClose={() => setDialog(null)}
        />
      ) : null}
    </SettingsPageContainer>
  );
}
