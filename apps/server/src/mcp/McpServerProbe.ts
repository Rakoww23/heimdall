// JSON-RPC from a server the user configured is read loosely: only ids, results and errors.
// @effect-diagnostics globalJsonInEffect:off
import {
  type McpHttpTransport,
  type McpServerProbeResult,
  type McpServerProbeTool,
  type McpStdioTransport,
  type ProjectId,
  type ResolvedMcpServer,
  McpServerProbeError,
  mcpServerVariableRecord,
} from "@t3tools/contracts";
import * as HostProcess from "@t3tools/shared/HostProcess";
import { resolveProjectSettings } from "@t3tools/shared/projectSettings";
import { resolveSpawnCommand } from "@t3tools/shared/shell";
import * as Clock from "effect/Clock";
import * as Context from "effect/Context";
import * as Deferred from "effect/Deferred";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import * as ChildProcess from "effect/process/ChildProcess";
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner";
import * as Queue from "effect/Queue";
import * as Stream from "effect/Stream";

import * as ServerSettings from "../serverSettings.ts";
import { readLoginShellVariables } from "../os-jank.ts";
import { mcpHttpSession } from "./AcpMcpStdioBridge.ts";
import * as McpClientOAuth from "./McpClientOAuth.ts";
import {
  environmentReferenceNames,
  expandEnvironmentReferences,
} from "./mcpEnvironmentReferences.ts";

const PROBE_TIMEOUT = "20 seconds";
const MCP_PROTOCOL_VERSION = "2025-06-18";
const LOG_TAIL_CHARS = 2_000;
const CLIENT_NAME = "heimdall-check";

export interface McpServerProbeInput {
  readonly name: string;
  readonly projectId?: ProjectId | undefined;
  /** The folder a command server starts in, as in the project's sessions. */
  readonly cwd?: string | undefined;
}

export class McpServerProbe extends Context.Service<
  McpServerProbe,
  {
    /**
     * Starts a configured server as an agent would, initializes it and lists its tools. A command
     * server runs only for the check and is stopped after it.
     */
    readonly probe: (
      input: McpServerProbeInput,
    ) => Effect.Effect<McpServerProbeResult, McpServerProbeError>;
  }
>()("t3/mcp/McpServerProbe") {}

class ProbeFailure {
  readonly message: string;
  readonly signInRequired: boolean;
  constructor(message: string, signInRequired = false) {
    this.message = message;
    this.signInRequired = signInRequired;
  }
}

function record(value: unknown): Readonly<Record<string, unknown>> | undefined {
  return typeof value === "object" && value !== null
    ? (value as Readonly<Record<string, unknown>>)
    : undefined;
}

function serverInfo(initialized: unknown): McpServerProbeResult["server"] {
  const info = record(record(initialized)?.serverInfo);
  if (typeof info?.name !== "string") return undefined;
  return typeof info.version === "string"
    ? { name: info.name, version: info.version }
    : { name: info.name };
}

function toolsOf(listed: unknown): ReadonlyArray<McpServerProbeTool> {
  const tools = record(listed)?.tools;
  if (!Array.isArray(tools)) return [];
  return tools.flatMap((tool): ReadonlyArray<McpServerProbeTool> => {
    const entry = record(tool);
    if (typeof entry?.name !== "string") return [];
    return typeof entry.description === "string" && entry.description.trim().length > 0
      ? [{ name: entry.name, description: entry.description.trim() }]
      : [{ name: entry.name }];
  });
}

/** Secret values the server was given, so its log never shows them. */
function secretValues(transport: McpStdioTransport | McpHttpTransport): ReadonlyArray<string> {
  const variables = transport.type === "stdio" ? transport.env : transport.headers;
  return variables
    .filter((variable) => variable.sensitive && variable.value.length >= 4)
    .map((variable) => variable.value);
}

function masked(text: string, secrets: ReadonlyArray<string>): string {
  return secrets.reduce((current, secret) => current.split(secret).join("••••"), text);
}

const encoder = new TextEncoder();

/** Newline-delimited JSON-RPC over the command's stdin and stdout, as MCP's stdio transport. */
const probeStdio = Effect.fn("McpServerProbe.probeStdio")(function* (
  transport: McpStdioTransport,
  cwd: string | undefined,
  log: { text: string },
) {
  const spawner = yield* ChildProcessSpawner.ChildProcessSpawner;
  const env = mcpServerVariableRecord(transport.env);
  const spawn = yield* resolveSpawnCommand(transport.command, transport.args, {
    env,
    extendEnv: true,
  });
  const handle = yield* spawner
    .spawn(
      ChildProcess.make(spawn.command, spawn.args, {
        env,
        extendEnv: true,
        shell: spawn.shell,
        ...(cwd === undefined ? {} : { cwd }),
        forceKillAfter: "2 seconds",
      }),
    )
    .pipe(
      Effect.mapError(
        (cause) => new ProbeFailure(`Couldn't start ${transport.command}: ${cause.message}`),
      ),
    );

  const outgoing = yield* Queue.unbounded<string>();
  yield* Stream.fromQueue(outgoing).pipe(
    Stream.map((line) => encoder.encode(`${line}\n`)),
    Stream.run(handle.stdin),
    Effect.ignore,
    Effect.forkScoped,
  );
  yield* handle.stderr.pipe(
    Stream.decodeText(),
    Stream.runForEach((chunk) =>
      Effect.sync(() => {
        log.text = (log.text + chunk).slice(-LOG_TAIL_CHARS);
      }),
    ),
    Effect.ignore,
    Effect.forkScoped,
  );

  const pending = new Map<number, Deferred.Deferred<unknown, ProbeFailure>>();
  const exited = new ProbeFailure("The server stopped before it answered.");
  yield* handle.stdout.pipe(
    Stream.decodeText(),
    Stream.splitLines,
    Stream.runForEach((line) => {
      let message: Readonly<Record<string, unknown>> | undefined;
      try {
        message = record(JSON.parse(line));
      } catch {
        return Effect.void;
      }
      const waiting = typeof message?.id === "number" ? pending.get(message.id) : undefined;
      if (message === undefined || waiting === undefined) return Effect.void;
      const error = record(message.error);
      return error === undefined
        ? Deferred.succeed(waiting, message.result)
        : Deferred.fail(
            waiting,
            new ProbeFailure(
              typeof error.message === "string" ? error.message : "The server refused the request.",
            ),
          );
    }),
    Effect.ignore,
    Effect.andThen(
      Effect.forEach(pending.values(), (waiting) => Deferred.fail(waiting, exited), {
        discard: true,
      }),
    ),
    Effect.forkScoped,
  );

  let nextId = 1;
  const request = Effect.fn("McpServerProbe.request")(function* (method: string, params: unknown) {
    const id = nextId++;
    const answer = yield* Deferred.make<unknown, ProbeFailure>();
    pending.set(id, answer);
    yield* Queue.offer(outgoing, JSON.stringify({ jsonrpc: "2.0", id, method, params }));
    return yield* Deferred.await(answer);
  });

  const initialized = yield* request("initialize", {
    protocolVersion: MCP_PROTOCOL_VERSION,
    capabilities: {},
    clientInfo: { name: CLIENT_NAME, version: "0.0.0" },
  });
  yield* Queue.offer(
    outgoing,
    JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }),
  );
  const listed = yield* request("tools/list", {});
  return { initialized, listed };
});

const probeHttp = Effect.fn("McpServerProbe.probeHttp")(function* (
  server: ResolvedMcpServer,
  transport: McpHttpTransport,
  oauth: Option.Option<McpClientOAuth.McpClientOAuth["Service"]>,
) {
  const token = Option.isSome(oauth) ? yield* oauth.value.accessToken(server) : undefined;
  const session = yield* mcpHttpSession({
    endpoint: transport.url,
    headers: mcpServerVariableRecord(transport.headers),
    ...(token === undefined ? {} : { authorization: `Bearer ${token}` }),
    clientName: CLIENT_NAME,
  });
  const listed = yield* session.request("tools/list", {});
  return { initialized: session.initialized, listed };
});

const make = Effect.gen(function* () {
  const settings = yield* Effect.serviceOption(ServerSettings.ServerSettingsService);
  const spawner = yield* ChildProcessSpawner.ChildProcessSpawner;
  const oauth = yield* Effect.serviceOption(McpClientOAuth.McpClientOAuth);

  const resolve = Effect.fn("McpServerProbe.resolve")(function* (input: McpServerProbeInput) {
    if (Option.isNone(settings)) {
      return yield* new McpServerProbeError({ message: "This server keeps no settings." });
    }
    const current = yield* settings.value.getSettings.pipe(
      Effect.mapError(
        (cause) => new McpServerProbeError({ message: "Couldn't read the settings.", cause }),
      ),
    );
    const config = resolveProjectSettings(current, input.projectId ?? null).settings.mcpServers[
      input.name
    ];
    if (config === undefined) {
      return yield* new McpServerProbeError({ message: `No server is named ${input.name}.` });
    }
    const saved: ResolvedMcpServer = { name: input.name, transport: config.transport };
    const names = environmentReferenceNames([saved]);
    if (names.length === 0) return { server: saved, missing: [] as ReadonlyArray<string> };
    const environment = yield* HostProcess.Environment;
    const unset = names.filter((name) => environment[name] === undefined);
    const shell: Partial<Record<string, string>> =
      unset.length === 0
        ? {}
        : yield* readLoginShellVariables(unset).pipe(
            Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, spawner),
            Effect.orElseSucceed(() => ({})),
          );
    const expanded = expandEnvironmentReferences(
      [saved],
      (name) => environment[name] ?? shell[name],
    );
    return { server: expanded.servers[0] ?? saved, missing: expanded.missing };
  });

  const probe = Effect.fn("McpServerProbe.probe")(function* (input: McpServerProbeInput) {
    const started = yield* Clock.currentTimeMillis;
    const { server, missing } = yield* resolve(input);
    const elapsed = Effect.map(Clock.currentTimeMillis, (now) => now - started);
    if (missing.length > 0) {
      return {
        status: "failed",
        tools: [],
        message: `Set ${missing.join(", ")} before agents can start this server.`,
        elapsedMs: yield* elapsed,
      } satisfies McpServerProbeResult;
    }
    const transport = server.transport;
    const log = { text: "" };
    const attempt =
      transport.type === "stdio"
        ? probeStdio(transport, input.cwd, log)
        : probeHttp(server, transport, oauth).pipe(
            Effect.mapError((cause) =>
              cause.httpStatus === 401 || cause.httpStatus === 403
                ? new ProbeFailure("The server wants you to sign in.", true)
                : new ProbeFailure(
                    cause.httpStatus !== undefined
                      ? `The server answered with HTTP ${cause.httpStatus}.`
                      : `Couldn't reach ${transport.url}: ${cause.message}`,
                  ),
            ),
          );
    const outcome = yield* attempt.pipe(
      Effect.scoped,
      Effect.timeoutOrElse({
        duration: PROBE_TIMEOUT,
        orElse: () => Effect.fail(new ProbeFailure("The server didn't answer within 20 seconds.")),
      }),
      Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, spawner),
      Effect.result,
    );
    const secrets = secretValues(transport);
    const logText = masked(log.text, secrets).trim();
    const withLog = logText.length > 0 ? { log: logText } : {};
    if (outcome._tag === "Success") {
      const info = serverInfo(outcome.success.initialized);
      return {
        status: "connected",
        ...(info === undefined ? {} : { server: info }),
        tools: toolsOf(outcome.success.listed),
        ...withLog,
        elapsedMs: yield* elapsed,
      } satisfies McpServerProbeResult;
    }
    const failure = outcome.failure;
    return {
      status: failure.signInRequired ? "sign-in-required" : "failed",
      tools: [],
      message: masked(failure.message, secrets),
      ...withLog,
      elapsedMs: yield* elapsed,
    } satisfies McpServerProbeResult;
  });

  return { probe } satisfies McpServerProbe["Service"];
});

export const layer = Layer.effect(McpServerProbe, make);
