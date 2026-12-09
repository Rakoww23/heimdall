#!/usr/bin/env node
// Heimdall: renders every tracked PNG/ICO app icon and the Android launcher artwork from
// assets/heimdall/*.svg with sharp. Replaces the macOS-only Icon Composer exports for this fork.

import * as NodeRuntime from "@effect/platform-node/NodeRuntime";
import * as NodeServices from "@effect/platform-node/NodeServices";
import * as Console from "effect/Console";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Path from "effect/Path";
import * as Schema from "effect/Schema";
import sharp from "sharp";

import { BRAND_ASSET_PATHS, DEVELOPMENT_PUBLIC_ICON_OVERRIDES } from "./lib/brand-assets.ts";
import { encodePngIco, WINDOWS_ICON_SIZES } from "./lib/icon-export.ts";

const ANDROID_CANVAS = 432;
// Android masks a 72dp safe area inside the 108dp canvas; the mark stays well inside it.
const ANDROID_MARK_SIZE = 300;

export class HeimdallIconRenderError extends Schema.TaggedError<HeimdallIconRenderError>()(
  "HeimdallIconRenderError",
  { output: Schema.String, cause: Schema.Defect() },
) {}

const renderSvg = (output: string, svg: Buffer, size: number) =>
  Effect.tryPromise({
    try: () =>
      sharp(svg, { density: Math.ceil((size / 120) * 72 * 2) })
        .resize(size, size)
        .png()
        .toBuffer(),
    catch: (cause) => new HeimdallIconRenderError({ output, cause }),
  });

const centerOnCanvas = (output: string, image: Buffer, canvas: number, inset?: number) =>
  Effect.tryPromise({
    try: () =>
      sharp({ create: { width: canvas, height: canvas, channels: 4, background: "#0000" } })
        .composite([
          inset === undefined
            ? { input: image, gravity: "center" }
            : { input: image, left: inset, top: inset },
        ])
        .png()
        .toBuffer(),
    catch: (cause) => new HeimdallIconRenderError({ output, cause }),
  });

const backgroundSvg = (inner: string, outer: string) =>
  Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><defs><radialGradient id="g" cx="50%" cy="38%" r="75%"><stop offset="0" stop-color="${inner}"/><stop offset="1" stop-color="${outer}"/></radialGradient></defs><rect width="120" height="120" fill="url(#g)"/></svg>`,
  );

const exportHeimdallIcons = Effect.gen(function* () {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const root = path.resolve(import.meta.dirname, "..");
  const iconSvg = Buffer.from(
    yield* fs.readFileString(path.join(root, "assets/heimdall/icon.svg")),
  );
  const markSvg = yield* fs.readFileString(path.join(root, "assets/heimdall/mark.svg"));
  // iOS applies its own mask, so it gets a square full-bleed canvas instead of the rounded tile.
  const squareSvg = Buffer.from(iconSvg.toString().replace('rx="26"', 'rx="0"'));
  // Android reduces monochrome and notification icons to alpha: one solid white shape, no pupil.
  const whiteMarkSvg = Buffer.from(
    markSvg
      .replace(/#[0-9A-Fa-f]{6}/g, "#FFFFFF")
      .replace('<circle cx="60" cy="78" r="3.1" fill="#FFFFFF"/>', ""),
  );

  const renderIco = (output: string) =>
    Effect.forEach(WINDOWS_ICON_SIZES, (size) =>
      renderSvg(output, iconSvg, size).pipe(Effect.map((contents) => ({ size, contents }))),
    ).pipe(Effect.map(encodePngIco));

  const renderFor = Effect.fn("renderFor")(function* (key: string, output: string) {
    if (key.endsWith("IosIconPng")) return yield* renderSvg(output, squareSvg, 1024);
    if (key.endsWith("MacIconPng") || key === "developmentDesktopIconPng") {
      // Classic macOS safe area: an 824px body inset 100px inside a 1024px transparent canvas.
      return yield* renderSvg(output, iconSvg, 824).pipe(
        Effect.flatMap((body) => centerOnCanvas(output, body, 1024, 100)),
      );
    }
    if (key.endsWith("UniversalIconPng") || key.endsWith("LinuxIconPng")) {
      return yield* renderSvg(output, iconSvg, 1024);
    }
    if (key.endsWith("WindowsIconIco") || key.endsWith("WebFaviconIco"))
      return yield* renderIco(output);
    if (key.endsWith("Favicon16Png")) return yield* renderSvg(output, iconSvg, 16);
    if (key.endsWith("Favicon32Png")) return yield* renderSvg(output, iconSvg, 32);
    if (key.endsWith("AppleTouchIconPng")) return yield* renderSvg(output, iconSvg, 180);
    if (key.endsWith("Icon192Png")) return yield* renderSvg(output, iconSvg, 192);
    if (key.endsWith("Icon512Png")) return yield* renderSvg(output, iconSvg, 512);
    return yield* Effect.die(`No Heimdall render rule for ${key}`);
  });

  for (const [key, relativePath] of Object.entries(BRAND_ASSET_PATHS)) {
    if (key.endsWith("IconComposerProject")) continue;
    yield* fs.writeFile(path.join(root, relativePath), yield* renderFor(key, relativePath));
  }
  for (const { sourceRelativePath, targetRelativePath } of DEVELOPMENT_PUBLIC_ICON_OVERRIDES) {
    yield* fs.copyFile(path.join(root, sourceRelativePath), path.join(root, targetRelativePath));
  }

  const androidMark = (output: string, svg: Buffer) =>
    renderSvg(output, svg, ANDROID_MARK_SIZE).pipe(
      Effect.flatMap((mark) => centerOnCanvas(output, mark, ANDROID_CANVAS)),
    );
  const androidOutputs = [
    ["android-icon-foreground.png", androidMark("foreground", Buffer.from(markSvg))],
    ["android-icon-mark.png", androidMark("mark", whiteMarkSvg)],
    [
      "android-icon-background-dev.png",
      renderSvg("dev", backgroundSvg("#3b1fa8", "#141026"), ANDROID_CANVAS),
    ],
    [
      "android-icon-background-nightly.png",
      renderSvg("nightly", backgroundSvg("#1a1830", "#0a0b10"), ANDROID_CANVAS),
    ],
    ["android-notification-icon.png", renderSvg("notification", whiteMarkSvg, 96)],
  ] as const;
  for (const [name, render] of androidOutputs) {
    yield* fs.writeFile(path.join(root, "apps/mobile/assets", name), yield* render);
  }
  yield* Console.log("Heimdall icons exported.");
});

if (import.meta.main) {
  exportHeimdallIcons.pipe(Effect.provide(NodeServices.layer), NodeRuntime.runMain);
}
