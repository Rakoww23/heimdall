import * as NodeServices from "@effect/platform-node/NodeServices";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";

import * as ServerSettings from "../serverSettings.ts";
import * as McpServerProbe from "./McpServerProbe.ts";

// A stdio MCP server that answers initialize and tools/list, and logs its token to stderr.
const DEMO_SERVER = `
const rl = require("node:readline").createInterface({ input: process.stdin });
const send = (m) => process.stdout.write(JSON.stringify(m) + "\\n");
process.stderr.write("starting with " + process.env.DEMO_TOKEN + "\\n");
rl.on("line", (line) => {
  const m = JSON.parse(line);
  if (m.method === "initialize") send({ jsonrpc: "2.0", id: m.id, result: { serverInfo: { name: "demo", version: "1.2.3" } } });
  if (m.method === "tools/list") send({ jsonrpc: "2.0", id: m.id, result: { tools: [{ name: "echo", description: " Echoes. " }, { name: "time" }] } });
});
`;

const probeWith = (script: string) =>
  Effect.gen(function* () {
    const probe = yield* McpServerProbe.McpServerProbe;
    return yield* probe.probe({ name: "demo" });
  }).pipe(
    Effect.provide(
      McpServerProbe.layer.pipe(
        Layer.provide(
          ServerSettings.layerTest({
            mcpServers: {
              demo: {
                enabled: true,
                transport: {
                  type: "stdio",
                  command: "node",
                  args: ["-e", script],
                  env: [{ name: "DEMO_TOKEN", value: "secret-value-42", sensitive: true }],
                },
              },
            },
          }),
        ),
        Layer.provideMerge(NodeServices.layer),
      ),
    ),
  );

describe("McpServerProbe", () => {
  it.effect("starts a command server and lists its tools, masking its secrets in the log", () =>
    Effect.gen(function* () {
      const result = yield* probeWith(DEMO_SERVER);
      expect(result.status).toBe("connected");
      expect(result.server).toEqual({ name: "demo", version: "1.2.3" });
      expect(result.tools).toEqual([{ name: "echo", description: "Echoes." }, { name: "time" }]);
      expect(result.log).toBe("starting with ••••");
    }),
  );

  it.effect("reports a server that stops before answering", () =>
    Effect.gen(function* () {
      const result = yield* probeWith(
        `process.stderr.write("bad config " + process.env.DEMO_TOKEN); process.exit(1);`,
      );
      expect(result.status).toBe("failed");
      expect(result.message).toBe("The server stopped before it answered.");
      expect(result.log).toBe("bad config ••••");
    }),
  );
});
