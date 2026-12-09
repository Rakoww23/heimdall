import {
  AuthSettingsWriteScope,
  type AgentToolsSkill,
  type EnvironmentId,
} from "@t3tools/contracts";
import { useAtomValue } from "@effect/atom-react";
import { T, useGT, useMessages } from "gt-react";
import { FolderOpenIcon } from "lucide-react";
import { useState } from "react";

import { formatEnvironmentQueryError, useEnvironmentQuery } from "../../state/query";
import { serverEnvironment } from "../../state/server";
import { useEnvironmentScope } from "../../state/session";
import { shellEnvironment } from "../../state/shell";
import { useAtomCommand } from "../../state/use-atom-command";
import { ProviderInstanceIcon } from "../chat/ProviderInstanceIcon";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Spinner } from "../ui/spinner";
import { Switch } from "../ui/switch";
import { toastManager } from "../ui/toast";
import { SettingsPageContainer, SettingsRow, SettingsSection } from "./settingsLayout";
import { useSettingsScope } from "./SettingsScopeContext";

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
  const list = useEnvironmentQuery(serverEnvironment.toolsList({ environmentId, input: {} }), m);
  const save = useAtomCommand(serverEnvironment.updateSettings, { reportFailure: false });
  const openInEditor = useAtomCommand(shellEnvironment.openInEditor, { reportFailure: false });
  const canWriteSettings = useEnvironmentScope(environmentId, AuthSettingsWriteScope);
  const projectScoped = scope.kind === "project" || scope.kind === "checkout";
  const canEdit = canWriteSettings && settings !== null && !projectScoped;
  const editNote = !canWriteSettings
    ? gt`This connection lacks permission to change settings on the selected environment.`
    : projectScoped
      ? gt`Skills are switched on and off for the whole environment. Select All projects to change them.`
      : null;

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
    const result = await save({
      environmentId,
      input: { patch: { disabledSkills: enabled ? others : [...others, skill.name] } },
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
          <Input
            size="sm"
            type="search"
            className="w-48"
            aria-label={gt`Search skills`}
            placeholder={gt`Search skills`}
            value={query}
            onValueChange={setQuery}
          />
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
                      checked={skill.settingsEnabled}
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
    </SettingsPageContainer>
  );
}
