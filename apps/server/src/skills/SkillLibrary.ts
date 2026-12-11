import {
  SkillLibraryError,
  SourceControlProviderKind,
  type SkillCreateInput,
  type SkillCreateResult,
  type SkillImportInput,
  type SkillImportResult,
  type SkillLibraryTarget,
} from "@t3tools/contracts";
import * as HostProcess from "@t3tools/shared/HostProcess";
import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Layer from "effect/Layer";
import * as Path from "effect/Path";

import { SourceControlRepositoryService } from "../sourceControl/SourceControlRepositoryService.ts";

const SKILL_FILE = "SKILL.md";
const SKILL_NAME = /^[a-z0-9][a-z0-9-]{0,63}$/;
const IGNORED_FOLDERS = new Set([".git", "node_modules"]);
const MAX_SEARCH_DEPTH = 5;

/**
 * Writes skills where Claude Code finds them: `~/.claude/skills/<name>` for every project, or
 * `<project>/.claude/skills/<name>` for one. Never replaces a skill that already exists.
 */
export class SkillLibrary extends Context.Service<
  SkillLibrary,
  {
    readonly create: (
      input: SkillCreateInput,
    ) => Effect.Effect<SkillCreateResult, SkillLibraryError>;
    readonly importFromRepository: (
      input: SkillImportInput,
    ) => Effect.Effect<SkillImportResult, SkillLibraryError>;
  }
>()("t3/skills/SkillLibrary") {}

const make = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const repositories = yield* SourceControlRepositoryService;

  const failWith =
    (message: string) =>
    <A, E, R>(effect: Effect.Effect<A, E, R>) =>
      effect.pipe(Effect.mapError((cause) => new SkillLibraryError({ message, cause })));

  const exists = (target: string) =>
    fileSystem.exists(target).pipe(Effect.orElseSucceed(() => false));

  const skillsRoot = Effect.fn("SkillLibrary.skillsRoot")(function* (target: SkillLibraryTarget) {
    if (target.scope === "user") {
      return path.join(yield* HostProcess.HomeDirectory, ".claude", "skills");
    }
    if (target.cwd === undefined) {
      return yield* new SkillLibraryError({ message: "Pick a project for a project skill." });
    }
    if (!(yield* exists(target.cwd))) {
      return yield* new SkillLibraryError({ message: `${target.cwd} doesn't exist.` });
    }
    return path.join(target.cwd, ".claude", "skills");
  });

  /** Folders holding a SKILL.md, without looking inside a skill for more. */
  const findSkillFolders: (
    root: string,
    depth: number,
  ) => Effect.Effect<ReadonlyArray<string>, SkillLibraryError> = Effect.fn(
    "SkillLibrary.findSkillFolders",
  )(function* (root: string, depth: number) {
    const entries = yield* fileSystem
      .readDirectoryEntries(root)
      .pipe(failWith(`Couldn't read ${root}.`));
    if (entries.some((entry) => entry.type === "File" && entry.name === SKILL_FILE)) {
      return [root];
    }
    if (depth >= MAX_SEARCH_DEPTH) return [];
    const nested = yield* Effect.forEach(
      entries.filter((entry) => entry.type === "Directory" && !IGNORED_FOLDERS.has(entry.name)),
      (entry) => findSkillFolders(path.join(root, entry.name), depth + 1),
    );
    return nested.flat();
  });

  const create: SkillLibrary["Service"]["create"] = Effect.fn("SkillLibrary.create")(
    function* (input) {
      const folder = path.join(yield* skillsRoot(input), input.name);
      if (yield* exists(folder)) {
        return yield* new SkillLibraryError({
          message: `A skill named ${input.name} already exists in ${path.dirname(folder)}.`,
        });
      }
      const file = path.join(folder, SKILL_FILE);
      yield* fileSystem
        .makeDirectory(folder, { recursive: true })
        .pipe(
          Effect.andThen(fileSystem.writeFileString(file, input.contents, { flag: "wx" })),
          failWith(`Couldn't write ${file}.`),
        );
      return { path: file };
    },
  );

  const importFromRepository: SkillLibrary["Service"]["importFromRepository"] = Effect.fn(
    "SkillLibrary.importFromRepository",
  )(function* (input) {
    const root = yield* skillsRoot(input);
    const isUrl = /^[a-z][a-z0-9+.-]*:\/\/|^git@/i.test(input.repository);
    const repositoryName = input.repository
      .replace(/\.git$/i, "")
      .split(/[/:]/)
      .findLast((part) => part.length > 0)
      ?.toLowerCase();
    return yield* Effect.scoped(
      Effect.gen(function* () {
        const temporary = yield* fileSystem
          .makeTempDirectoryScoped({ prefix: "heimdall-skills-" })
          .pipe(failWith("Couldn't create a temporary folder."));
        const checkout = path.join(temporary, "repository");
        yield* repositories
          .cloneRepository(
            isUrl
              ? { remoteUrl: input.repository, destinationPath: checkout }
              : {
                  provider: SourceControlProviderKind.make("github"),
                  repository: input.repository,
                  destinationPath: checkout,
                },
          )
          .pipe(failWith(`Couldn't clone ${input.repository}.`));
        const base = path.resolve(checkout, input.path?.trim() ?? "");
        if (path.relative(checkout, base).startsWith("..")) {
          return yield* new SkillLibraryError({
            message: "That folder is outside the repository.",
          });
        }
        const folders = yield* findSkillFolders(base, 0);
        if (folders.length === 0) {
          return yield* new SkillLibraryError({
            message: `No ${SKILL_FILE} found in ${input.repository}${input.path ? `/${input.path}` : ""}.`,
          });
        }
        const installed: Array<{ name: string; path: string }> = [];
        const skipped: string[] = [];
        for (const folder of folders) {
          const name =
            folder === checkout ? (repositoryName ?? "") : path.basename(folder).toLowerCase();
          const destination = path.join(root, name);
          if (!SKILL_NAME.test(name) || (yield* exists(destination))) {
            skipped.push(name || path.basename(folder));
            continue;
          }
          yield* fileSystem
            .makeDirectory(root, { recursive: true })
            .pipe(
              Effect.andThen(fileSystem.copy(folder, destination, { overwrite: false })),
              Effect.andThen(
                fileSystem
                  .remove(path.join(destination, ".git"), { recursive: true })
                  .pipe(Effect.ignore),
              ),
              failWith(`Couldn't copy ${name}.`),
            );
          installed.push({ name, path: path.join(destination, SKILL_FILE) });
        }
        return { installed, skipped };
      }),
    );
  });

  return SkillLibrary.of({ create, importFromRepository });
});

export const layer = Layer.effect(SkillLibrary, make);
