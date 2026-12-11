import * as NodeServices from "@effect/platform-node/NodeServices";
import type { SourceControlCloneRepositoryInput } from "@t3tools/contracts";
import * as HostProcess from "@t3tools/shared/HostProcess";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Layer from "effect/Layer";
import * as Path from "effect/Path";

import { SourceControlRepositoryService } from "../sourceControl/SourceControlRepositoryService.ts";
import * as SkillLibrary from "./SkillLibrary.ts";

/** A clone that writes a repository with two skills, one nested, and a non-skill folder. */
const fakeRepositories = Layer.effect(
  SourceControlRepositoryService,
  Effect.gen(function* () {
    const fileSystem = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    return SourceControlRepositoryService.of({
      cloneRepository: (input: SourceControlCloneRepositoryInput) =>
        Effect.gen(function* () {
          const write = (file: string) =>
            fileSystem
              .makeDirectory(path.dirname(path.join(input.destinationPath, file)), {
                recursive: true,
              })
              .pipe(
                Effect.andThen(
                  fileSystem.writeFileString(path.join(input.destinationPath, file), file),
                ),
              );
          yield* write("skills/review/SKILL.md");
          yield* write("skills/review/scripts/check.sh");
          yield* write("skills/group/deploy/SKILL.md");
          yield* write("docs/README.md");
          return {
            cwd: input.destinationPath,
            remoteUrl: "https://example.test/x",
            repository: null,
          };
        }).pipe(Effect.orDie),
    } as never);
  }),
);

const withLibrary = <A, E>(
  run: (input: {
    library: SkillLibrary.SkillLibrary["Service"];
    home: string;
    fileSystem: FileSystem.FileSystem;
    path: Path.Path;
  }) => Effect.Effect<A, E>,
) =>
  Effect.gen(function* () {
    const fileSystem = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const home = yield* fileSystem.makeTempDirectoryScoped({ prefix: "skill-library-test-" });
    const library = yield* SkillLibrary.SkillLibrary.pipe(
      Effect.provide(SkillLibrary.layer.pipe(Layer.provide(fakeRepositories))),
    );
    return yield* run({ library, home, fileSystem, path }).pipe(
      Effect.provideService(HostProcess.HomeDirectory, home),
    );
  }).pipe(Effect.scoped, Effect.provide(NodeServices.layer));

describe("SkillLibrary", () => {
  it.effect("creates a user skill and refuses to replace it", () =>
    withLibrary(({ library, home, fileSystem, path }) =>
      Effect.gen(function* () {
        const created = yield* library.create({
          scope: "user",
          name: "notes",
          contents: "# Notes",
        });
        expect(created.path).toBe(path.join(home, ".claude", "skills", "notes", "SKILL.md"));
        expect(yield* fileSystem.readFileString(created.path)).toBe("# Notes");

        const again = yield* Effect.flip(
          library.create({ scope: "user", name: "notes", contents: "# Other" }),
        );
        expect(again.message).toContain("already exists");
        expect(yield* fileSystem.readFileString(created.path)).toBe("# Notes");
      }),
    ),
  );

  it.effect("imports every skill folder from a repository, skipping ones that exist", () =>
    withLibrary(({ library, home, fileSystem, path }) =>
      Effect.gen(function* () {
        const project = path.join(home, "project");
        yield* fileSystem.makeDirectory(project);
        yield* library.create({ scope: "project", cwd: project, name: "deploy", contents: "mine" });

        const result = yield* library.importFromRepository({
          scope: "project",
          cwd: project,
          repository: "acme/skills",
        });
        const root = path.join(project, ".claude", "skills");
        expect(result.installed).toEqual([
          { name: "review", path: path.join(root, "review", "SKILL.md") },
        ]);
        expect(result.skipped).toEqual(["deploy"]);
        expect(yield* fileSystem.exists(path.join(root, "review", "scripts", "check.sh"))).toBe(
          true,
        );
        expect(yield* fileSystem.readFileString(path.join(root, "deploy", "SKILL.md"))).toBe(
          "mine",
        );
      }),
    ),
  );
});
