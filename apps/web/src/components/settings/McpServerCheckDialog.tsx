import type { EnvironmentId, McpServerProbeResult, ProjectId } from "@t3tools/contracts";
import { T, useGT, useMessages } from "gt-react";
import { useRef, useState } from "react";

import { cn } from "../../lib/utils";
import { formatEnvironmentQueryError } from "../../state/query";
import { serverEnvironment } from "../../state/server";
import { useAtomCommand } from "../../state/use-atom-command";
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
import { Spinner } from "../ui/spinner";

type CheckState =
  | { readonly name: string; readonly phase: "checking" }
  | { readonly name: string; readonly phase: "done"; readonly result: McpServerProbeResult }
  | { readonly name: string; readonly phase: "error"; readonly message: string };

/** Starts a server as an agent would, then shows what it answered: its tools, or why it failed. */
export function useMcpServerCheck(environmentId: EnvironmentId, projectId: ProjectId | undefined) {
  const m = useMessages();
  const probe = useAtomCommand(serverEnvironment.toolsProbeMcpServer, { reportFailure: false });
  const [state, setState] = useState<CheckState | null>(null);
  const latest = useRef(0);

  const check = async (name: string) => {
    const run = ++latest.current;
    setState({ name, phase: "checking" });
    const outcome = await probe({
      environmentId,
      input: projectId === undefined ? { name } : { name, projectId },
    });
    if (run !== latest.current) return;
    setState(
      outcome._tag === "Failure"
        ? { name, phase: "error", message: formatEnvironmentQueryError(outcome.cause, m) }
        : { name, phase: "done", result: outcome.value },
    );
  };

  const close = () => {
    latest.current += 1;
    setState(null);
  };

  const dialog =
    state === null ? null : (
      <McpServerCheckDialog state={state} onRetry={() => void check(state.name)} onClose={close} />
    );
  return { check, dialog };
}

function McpServerCheckDialog(props: {
  readonly state: CheckState;
  readonly onRetry: () => void;
  readonly onClose: () => void;
}) {
  const gt = useGT();
  const { state } = props;
  return (
    <Dialog open onOpenChange={(open) => (open ? undefined : props.onClose())}>
      <DialogPopup className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>{gt`Check ${{ server: state.name }}`}</DialogTitle>
          <DialogDescription>
            <T>
              Heimdall starts the server as an agent would, asks for its tools and stops it again.
            </T>
          </DialogDescription>
        </DialogHeader>
        <DialogPanel>
          <div className="flex flex-col gap-4">
            {state.phase === "checking" ? (
              <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
                <Spinner size="sm" tone="muted" />
                <T>Starting the server and asking for its tools…</T>
              </p>
            ) : state.phase === "error" ? (
              <p role="alert" className="text-sm text-destructive-foreground">
                {state.message}
              </p>
            ) : (
              <CheckResult result={state.result} />
            )}
          </div>
        </DialogPanel>
        <DialogFooter>
          <Button variant="outline" onClick={props.onClose}>
            <T>Close</T>
          </Button>
          <Button disabled={state.phase === "checking"} onClick={props.onRetry}>
            <T>Check again</T>
          </Button>
        </DialogFooter>
      </DialogPopup>
    </Dialog>
  );
}

function CheckResult({ result }: { readonly result: McpServerProbeResult }) {
  const gt = useGT();
  const seconds = (result.elapsedMs / 1000).toFixed(1);
  const reported =
    result.server === undefined
      ? null
      : result.server.version === undefined
        ? result.server.name
        : `${result.server.name} ${result.server.version}`;
  return (
    <>
      <div className="flex items-start gap-2 text-sm" role="status">
        <span
          aria-hidden
          className={cn(
            "mt-1.5 size-2 shrink-0 rounded-full",
            result.status === "connected"
              ? "bg-success"
              : result.status === "sign-in-required"
                ? "bg-warning"
                : "bg-destructive",
          )}
        />
        <div className="min-w-0">
          <p className="font-medium">
            {result.status === "connected" ? (
              <T>Connected</T>
            ) : result.status === "sign-in-required" ? (
              <T>Needs sign-in</T>
            ) : (
              <T>Couldn't connect</T>
            )}
          </p>
          <p className="text-muted-foreground">
            {result.status === "connected"
              ? reported === null
                ? gt`${{ count: result.tools.length }} tools · ${{ seconds }} s`
                : gt`${{ server: reported }} · ${{ count: result.tools.length }} tools · ${{ seconds }} s`
              : result.status === "sign-in-required"
                ? gt`Sign in to it from its row, then check again.`
                : result.message}
          </p>
        </div>
      </div>
      {result.tools.length > 0 ? (
        <ul className="max-h-72 divide-y divide-border/50 overflow-y-auto rounded-lg border border-border/60">
          {result.tools.map((tool) => (
            <li key={tool.name} className="px-3 py-2">
              <p className="font-mono text-xs">{tool.name}</p>
              {tool.description === undefined ? null : (
                <p className="line-clamp-2 text-xs text-muted-foreground">{tool.description}</p>
              )}
            </li>
          ))}
        </ul>
      ) : null}
      {result.log === undefined ? null : (
        <details className="text-xs">
          <summary className="cursor-pointer text-muted-foreground">
            <T>Server output</T>
          </summary>
          <pre className="mt-2 max-h-48 overflow-auto rounded-lg bg-muted/40 p-2 font-mono whitespace-pre-wrap">
            {result.log}
          </pre>
        </details>
      )}
    </>
  );
}
