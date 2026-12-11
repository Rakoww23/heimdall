# Heimdall — registro de decisiones

Heimdall es un fork no oficial de [T3 Code](https://github.com/pingdotgg/t3code) (MIT). Este archivo es el punto de entrada para cualquier agente o persona que continúe el trabajo. Mantenerlo corto: decisiones y su porqué, no detalles que el código ya explica.

## Repositorios

- `origin` → https://github.com/Rakoww23/heimdall (fork público)
- `upstream` → https://github.com/pingdotgg/t3code (para traer mejoras: `git fetch upstream && git merge upstream/main`)

## Fases

1. **Personalización** (completada salvo ajustes que pida el usuario): marca Heimdall, identidad visual, UI.
2. **Integración de proveedores** (autorizada el 2026-12-08): Claude Code, Codex, OpenCode, OpenRouter y después modelos locales. Primero investigar lo que ya trae T3 Code y comprobar que cada IA funciona desde Heimdall; sin orquestador todavía.
3. **Orquestación inteligente**: agente central que reparte trabajo entre proveedores. No empezar sin autorización explícita del usuario.

## Metodología de trabajo (acordada el 2026-12-08)

Heimdall es de uso personal: equilibrio entre calidad, velocidad y consumo.

1. Priorizar lo que aporta valor real; no invertir mucho en detalles secundarios.
2. Reutilizar la infraestructura de T3 Code; no construir desde cero lo que ya existe.
3. Probar solo los archivos y funcionalidades tocados (`vp test run <archivos>`), salvo razón técnica.
4. Commits frecuentes y pequeños.
5. No repetir comprobaciones costosas; la suite completa la corre GitHub Actions (Linux), no Windows.
6. Consultar al usuario las decisiones importantes.
7. Mantener este archivo al día.

## Restricciones legales (no negociables)

- La licencia MIT cubre solo el código. Ver `TRADEMARK.md`: hay que **eliminar** el nombre "T3 Code", el wordmark, logos e iconos de T3 (`assets/`, `T3Wordmark`) y dominios `t3.codes`.
- Conservar `LICENSE` (copyright de T3 Tools) y `third-party-licenses/`.
- Atribución permitida solo en texto plano y factual, p. ej. "Fork no oficial basado en el código fuente de T3 Code", sin logos de T3.

## Entorno local (Windows)

- Toolchain: Vite+ (`vp`), que fija Node 26.14 y pnpm 12.26 desde `package.json`.
- `git config core.longpaths true` es necesario en Windows.
- Instalar: `vp i`. Ejecutar: `vp run dev` → web en `http://127.0.0.1:5733`, servidor en `13773`. Abrir la URL de emparejamiento (`/pair#token=…`) que imprime el log; la raíz sola no autentica.
- Sin Rust, el monitor de recursos se omite (solo telemetría de procesos; no bloquea).
- **App instalable (`Heimdall (Beta).exe`):** necesita Rust con el target `x86_64-pc-windows-msvc` y las librerías Spectre de Build Tools 2022 (los dos instalados el 2026-12-10). Se construye en `C:\Users\Admin\Heimdall-app\win-unpacked` con `$env:T3CODE_DESKTOP_UNTRUSTED_BUNDLE = "true"; node scripts/build-desktop-artifact.ts --platform win --target dir --arch x64 --output-dir C:\Users\Admin\Heimdall-app` (con `%USERPROFILE%\.cargo\bin` en el `PATH`). Esa variable omite la caché de bytecode del servidor (75 archivos), que haría superar el límite de 80 archivos del paquete; el coste es un primer arranque algo más lento. El acceso directo del escritorio apunta a ese `.exe`, y la app usa los datos reales de `~/.t3/userdata`.
- Problema conocido en esta máquina: el shim `vite-plus\bin\vp.exe` falla con "Windows error 3" al resolver la junction `data\current`. Solución temporal: anteponer `%LOCALAPPDATA%\vite-plus\data\1.9.0\bin` al `PATH`.

## Mapa de marca (dónde tocar)

- **Logo**: fuente en `assets/heimdall/{icon,mark}.svg`; componente `apps/web/src/components/HeimdallMark.tsx` (sidebar, páginas standalone, timeline). Las barras de la H usan `currentColor`; el puente y el ojo, la paleta fija. El splash de `apps/web/index.html` lleva el SVG en línea.
- **Iconos**: `vp run icons:export:heimdall` regenera desde `assets/heimdall/` todos los PNG/ICO de `assets/{prod,nightly,dev}`, `apps/web/public` y los iconos Android de `apps/mobile/assets`. Los proyectos de Icon Composer (`assets/*/app-icon.icon`, usados para iOS/macOS) tienen la marca de Heimdall en `text.svg`; los fondos de dev (plano) y nightly (nubes) son arte genérico de T3 que se conserva. `icons:export`/`icons:export:android` originales siguen existiendo pero solo funcionan en macOS y pisarían los PNG con el render de Icon Composer.
- Los nombres de archivo `t3-black-*`, los identificadores (`t3code`, `T3CODE_*`, `@t3tools/*`, ids de bundle, `t3.json`) y las carpetas de datos (`t3code-v2`, `~/.t3`) **no** se renombran: cambiarlos rompe builds, migraciones y datos existentes sin beneficio visible.
- **Nombre visible**: "Heimdall" en todo el texto de interfaz (web, escritorio, móvil, servidor, paquetes). Se conservan a propósito: los nombres heredados para migrar datos (`DesktopUserData.ts`, `DesktopLegacyLocalStorage.ts`), la atribución y las referencias a servicios reales de T3 (T3 Connect, T3 Chat) que la app sigue usando.
- **Traducciones**: las claves de `apps/{web,mobile,desktop}/src/i18n/translations` son hashes del texto inglés. Tras cambiar textos, `vp run i18n:generate` en cada app re-siembra en inglés; para conservar traducciones hay que copiar la traducción antigua a la clave nueva (se hizo con un script puntual) y luego `vp fmt` sobre los catálogos. En Windows `gt generate` reordena las claves: restaurar el orden previo para no generar diffs enormes. Idioma: sigue al del sistema/navegador (español para el usuario).
- **Enlaces**: descargas, issues, documentación, licencia y releases apuntan a `github.com/Rakoww23/heimdall`. Siguen apuntando a T3 por ser servicios funcionales sin sustituto aún: instalador del CLI (`t3.codes/install.*`), app web alojada (`app.t3.codes`), T3 Connect, manifiesto de modelos, esquema `t3.json` y la app móvil publicada. Revisar si Heimdall llega a tener distribución propia.
- **Colores**: tema oscuro estándar en `apps/web/src/index.css` (bloques `@variant dark` de `:root` y `[data-app-sidebar]`) y `T3_CODE_{DARK,LIGHT}_THEME_COLORS` en `packages/shared/src/themePalettes.ts` (móvil, editor de temas, render HTML). Si cambian, regenerar móvil con `vp run generate` en `apps/mobile`. El tema claro usa el violeta `#6A4AE6` como primario.
- El fondo de la cabecera de la barra lateral y del botón de enviar en modo Dev es el marcador de versión (`SidebarStageBackdrop.tsx`, variables `--stage-art-*`), teñido en violeta/cian. En la versión normal no aparece.

## Decisiones

| Fecha      | Decisión                                                                                                                                                                                                                       | Motivo                                                                                                                                                                             |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 2026-12-08 | Fork como `Rakoww23/heimdall`, clon con `--filter=blob:none`                                                                                                                                                                   | El repo pesa ~1,5 GB; clon parcial ahorra descarga                                                                                                                                 |
| 2026-12-08 | Este archivo es el registro de decisiones del proyecto                                                                                                                                                                         | Continuidad entre agentes                                                                                                                                                          |
| 2026-12-08 | Identidad visual "Bifröst prismático" (opción C)                                                                                                                                                                               | Elegida por el usuario: el puente arcoíris que conecta modelos encaja con el rol de hub                                                                                            |
| 2026-12-08 | Tema oscuro como base                                                                                                                                                                                                          | Elegido por el usuario                                                                                                                                                             |
| 2026-12-08 | Telemetría de producto desactivada por defecto (`apps/server/src/telemetry/AnalyticsService.ts`, `enabledByDefault = false`)                                                                                                   | Los eventos iban al ingest de T3; solo se reactiva con `T3CODE_TELEMETRY_ENABLED=true`. El aviso de telemetría del onboarding y de Ajustes se sustituyó por la atribución del fork |
| 2026-12-08 | Logo: conceptos generados con Higgsfield (gpt_image_2_6, 4 créditos) como referencia; el logo final se redibuja como SVG en código                                                                                             | Un SVG escala a cualquier tamaño, pesa poco y se puede animar                                                                                                                      |
| 2026-12-08 | Logo final: boceto 3, una H cuyo travesaño es el puente Bifröst (5 bandas: violeta, azul, cian, esmeralda, ámbar) con un ojo ámbar debajo                                                                                      | Elegido por el usuario: une la inicial, el puente y al guardián que vigila                                                                                                         |
| 2026-12-08 | Paleta: fondo `#0A0B10`, superficie `#12141C`, violeta `#7C5CFF`, azul `#3B82F6`, cian `#22D3EE`, esmeralda `#34D399`, ámbar `#F5B841`, marfil `#F4F1EA`                                                                       | Base del tema oscuro Bifröst                                                                                                                                                       |
| 2026-12-08 | Iconos renderizados con `sharp` (`scripts/export-heimdall-icons.ts`) en vez de Icon Composer                                                                                                                                   | Icon Composer solo existe en macOS; el equipo de desarrollo es Windows                                                                                                             |
| 2026-12-08 | Tema oscuro Bifröst aplicado al tema estándar y oscuro por defecto (antes seguía al sistema): `DEFAULT_THEME_SNAPSHOT` en `hooks/useTheme.ts` y el script previo al pintado de `index.html`                                    | El usuario eligió tema oscuro como base                                                                                                                                            |
| 2026-12-08 | Botones rellenos usan violeta `#7356f5` en vez de `#7C5CFF`                                                                                                                                                                    | Texto blanco sobre `#7C5CFF` da 4,35:1 y no llega al 4,5:1 exigido (WCAG AA); el logo y el foco conservan `#7C5CFF`                                                                |
| 2026-12-08 | Renombrado de todo el texto visible "T3 Code" → "Heimdall" (~1.150 apariciones), conservando traducciones                                                                                                                      | Restricción de marca de `TRADEMARK.md`                                                                                                                                             |
| 2026-12-08 | Atribución "fork no oficial basado en el código fuente de T3 Code" en la bienvenida y en Ajustes › Acerca de › Legal; el aviso del escritorio sobre frontends personalizados cita la licencia MIT en vez de los términos de T3 | Atribución factual permitida por `TRADEMARK.md`; los términos de T3 no aplican al fork                                                                                             |
| 2026-12-08 | Tema "T3 Chat" renombrado a "Bloom" (el id `t3-chat` se mantiene para no romper preferencias guardadas)                                                                                                                        | Nombre de producto de T3                                                                                                                                                           |
| 2026-12-08 | Actualizaciones de escritorio y CLI buscan releases en `Rakoww23/heimdall`                                                                                                                                                     | Evita que Heimdall se actualice a binarios de T3 Code                                                                                                                              |
| 2026-12-08 | Animaciones sobrias: solo el ojo del logo se abre una vez en el splash (520 ms, desactivado con `prefers-reduced-motion`)                                                                                                      | Personalidad sin animaciones continuas (regla de rendimiento de `AGENTS.md`)                                                                                                       |
| 2026-12-08 | Idioma: se mantiene la detección automática del sistema/navegador                                                                                                                                                              | Ya da español al usuario y respeta a otros usuarios                                                                                                                                |

## Estado de verificación de la fase 1

Pasan en local: formato, lint (oxlint), knip, i18n (`gt generate --check`), typecheck y el chequeo del React Compiler. Revisión manual en el navegador: bienvenida, barra lateral, ajustes y pantalla de carga.

Pruebas unitarias afectadas (265 archivos, en Windows): 159 de 4.060 fallaron en 45 archivos.

- **Corregidos (causados por el cambio de nombre):** `AcpAdapterV2.test.ts` (el mock `apps/server/scripts/acp-mock-agent.ts`), `remote.test.ts` (client-runtime), `speech.test.ts`, `paletteSearch.test.ts`, `SpeechService.test.ts` y `triagePrompt.test.ts` (sincronizado con `.github/triage/PLAYBOOK.md`). No se han vuelto a ejecutar tras la corrección.
- **Sin confirmar (no asumir que son previos al fork):** el resto. La mayoría falla por limitaciones de Windows: `FileSystem.symlink` sin permiso (requiere modo desarrollador o admin), sockets IPC Unix (`listen EACCES`), systemd/lingering, rutas con `\` frente a `/`, permisos `chmod` (438 frente a 493), Chromium de Playwright no instalado (`ServerBrowserPage.test.ts`) y timeouts. Algunos mensajes ahora dicen "Heimdall" (`bootService`, `serviceLauncher`, `up.test.ts`, `CodexInstallation`) y podrían esconder también una expectativa de texto antiguo.
- **No ejecutadas:** las 21 pruebas de navegador (`*.browser.test.tsx`) y la suite completa.
- **Cómo cerrarlo:** dejar que `ci.yml` las corra en Linux. Los jobs usan runners `blacksmith-*`, que un fork no tiene. La rama local `heimdall/ci-runners` ya los cambia a runners de GitHub, pero no se pudo subir: el token de GitHub de esta máquina no tiene el permiso `workflow` (requerido para tocar `.github/workflows`). El usuario debe volver a autenticar con ese permiso (`gh auth refresh -s workflow` o un token nuevo) y luego `git push origin heimdall/ci-runners`. `windows-tests.yml` (manual) sirve para iterar en Windows en la nube.

## Fase 2: proveedores (estado al 2026-12-08)

Todo reutiliza lo que T3 Code ya trae (**Ajustes → Proveedores**); no hay código nuevo. Guías de usuario: `docs/user/providers-*.md`, `text-generation.md`, `providers-acp.md`.

| IA                              | Vía en Heimdall                                                                                                                                                                                                            | Estado en esta máquina                                                                                                                                                    | Falta                                                                                                                                                                      |
| ------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Claude Code                     | Proveedor nativo (CLI `claude`)                                                                                                                                                                                            | v2.1.332, sesión Pro, **funciona** (turno real con Haiku 5.5)                                                                                                             | Nada                                                                                                                                                                       |
| Codex                           | Proveedor nativo (`npm i -g @openai/codex`)                                                                                                                                                                                | v0.174.0, ChatGPT Plus, **funciona** (turno real con GPT-6 Luna)                                                                                                          | Avisa de que los MCP `node_repl` y `cua_repl` de la config de Codex no encuentran su ruta; no bloquea                                                                      |
| OpenCode                        | Proveedor nativo (`npm i -g opencode-ai`)                                                                                                                                                                                  | v1.19.6, **funciona**: probado un turno real en un hilo con `opencode/deepseek-v4.1-flash-free`                                                                           | Nada                                                                                                                                                                       |
| Modelos gratuitos en la nube    | Vía OpenCode (OpenCode Zen, sin cuenta)                                                                                                                                                                                    | 12 modelos visibles (DeepSeek, GLM, Nemotron, MiMo…)                                                                                                                      | Nada; la lista cambia según OpenCode                                                                                                                                       |
| Modelos locales                 | Ollama (`winget install Ollama.Ollama`) + proveedor `ollama` en `~/.config/opencode/opencode.json`                                                                                                                         | Ollama 0.40.21, modelo `qwen3:4b` (cabe en la RTX 2060 de 6 GB); `OLLAMA_CONTEXT_LENGTH=16384` (variable de usuario) porque el prompt de agente de OpenCode no cabe en 4k | Funciona pero es lento: un turno de agente de OpenCode tardó 669 s (el modelo corre 21 % CPU / 79 % GPU a 16k). Si la app de Ollama no levanta el servidor, `ollama serve` |
| OpenRouter                      | Dos vías: instancia extra de Claude con `ANTHROPIC_BASE_URL=https://openrouter.ai/api` y `ANTHROPIC_AUTH_TOKEN` (ver `docs/user/providers-claude.md`), o proveedor `openrouter` dentro de OpenCode (`opencode auth login`) | Sin configurar                                                                                                                                                            | Clave de API de OpenRouter (la crea el usuario)                                                                                                                            |
| Texto ligero (títulos, commits) | **Text generators** acepta OpenRouter u OpenAI-compatible (Ollama en `http://localhost:11434/v1`)                                                                                                                          | Sin configurar                                                                                                                                                            | Opcional: apuntarlo a Ollama para no gastar cuota de agentes                                                                                                               |

Notas:

- Varias cuentas del mismo proveedor: crear otra instancia con su propio `CLAUDE_CONFIG_DIR` / `CODEX_HOME` o _shadow home_ (`docs/user/providers-codex.md`, `providers-claude.md`).
- Cualquier otro agente compatible con ACP se añade desde **Add provider → Show more** (registro ACP o comando local).
- **Usage** (barra lateral, `mod+u`) ya suma tokens, coste estimado y cuotas de Claude, Codex y OpenCode: es la fuente de datos para repartir consumo.
- El aviso de T3 "no local-model focus" se confirma en este equipo: el modelo local no sirve como agente. Su uso razonable es **Text generators** (títulos, commits) con un modelo sin modo de pensamiento; `qwen3:4b` piensa por defecto y tardó 117 s en un título. Instalado `llama3.2:3b` (sin modo de pensamiento): 8 s para un título, frente a 117 s de `qwen3:4b`. Es el modelo local preferido para tareas cortas.
- Antigravity (Gemini): instancia integrada de T3, método de acceso **Google account** (usa el plan Google AI Plus, sin cobro por uso; los métodos "Gemini API key" y "Agent Platform" sí cobran y no se usan). Heimdall instaló el runtime con el instalador oficial (`agy` v1.5.27 en `%LOCALAPPDATA%gy`). El inicio de sesión lo hace el usuario: **Sign in → Open browser**, y se pega en Heimdall el código que muestra la página de Antigravity. La cuenta ofrece un solo modelo: `gemini-4-hydrogen`. En **Usage → Limits** aparece su cuota semanal.
- Prueba en Heimdall: OpenCode se añadió en **Add provider → OpenCode** con los valores por defecto; Heimdall lo marcó _Authenticated_ y listó los modelos gratuitos y el local.

## Fase 3: orquestador (v2, jerarquía fija, 2026-12-08)

Sin código nuevo en el producto: una política en `heimdall/skills/heimdall-router/SKILL.md` que usa las herramientas MCP que T3 Code ya da a los agentes, `orchestrator_capabilities` y `delegate_task`.

**Jerarquía (decisión del usuario):** Claude es el líder por defecto: planifica, diseña, programa lo central y difícil, delega, supervisa e integra. Codex es el segundo al mando (funciones complementarias, errores, pruebas, refactors, revisiones, segundas opiniones) y sustituto si Claude no está disponible. Gemini/Antigravity es el especialista en investigación, documentos largos, multimodal y comparativas. Los modelos gratuitos de OpenCode y los locales de Ollama son recursos auxiliares. Las especializaciones son preferencias; el líder no cambia de forma arbitraria.

**Activación por defecto (sin escribir `$heimdall-router`):**

- Claude: en la instancia Claude, **Launch arguments** = `--append-system-prompt-file ~/.claude/skills/heimdall-router/SKILL.md`. El adaptador de Claude de T3 lee el archivo y lo añade al prompt de sistema en cada sesión nueva. Solo afecta a Claude dentro de Heimdall, no al Claude Code de la terminal.
- Codex: en la instancia Codex, **Launch arguments** = `-c 'developer_instructions="…"'`, que le indica seguir la skill como segundo al mando o líder interino. Se comprobó con `codex exec` que `developer_instructions` llega al modelo.
- Modelo por defecto de hilos nuevos: **Claude Sonnet 5.5** (Settings → Threads → New threads → Model; antes estaba en automático y resolvía a Codex). Sonnet en lugar de Opus para que la cuota del plan Pro dure; se puede cambiar ahí mismo.
- Elegir otro proveedor a mano en el selector de modelo sigue funcionando igual.
- Copias instaladas de la skill: `~/.claude/skills/heimdall-router/` y `~/.codex/skills/heimdall-router/`. Tras editarla, volver a copiar y usar **Restart agent session**. Estos ajustes viven en el perfil del servidor (`~/.t3/dev/settings.json` en desarrollo); en una instalación nueva hay que volver a ponerlos.

**Traspaso Claude ↔ Codex:** T3 ya traslada el historial al cambiar de proveedor en el mismo hilo (`docs/user/portable-handoffs.md`). La skill añade el protocolo: el líder interino resume el estado al tomar el mando y deja una nota de traspaso (objetivo, hecho, pendiente, decisiones, archivos, riesgos) antes de devolverlo a Claude.

**Limitaciones (sin resolver, requieren servidor):**

- _Cambio automático de líder al agotar cuota:_ **implementado** (commit `22796677cd`). Ajuste nuevo **Settings → Threads → Usage limits → Continue on the fallback model** (`continueLimitedThreadsOnFallback`): cuando un hilo se detiene por el límite de uso de su proveedor, el `UsageLimitRecoveryWorker` lo reanuda al momento con el **Fallback model** de _New threads_, por la misma vía que el botón _Resume_ del compositor (`manualContinuationOfRunId`), así que el traspaso portátil lleva el historial. Salvaguardas: solo actúa sobre fallos de los últimos 10 minutos (activarlo no mueve hilos antiguos), nunca sobre un hilo que ya está en el proveedor de respaldo (sin bucles) y lo intenta una sola vez por ejecución fallida. No requiere hora de restablecimiento. No devuelve el hilo a Claude cuando la cuota se restablece: eso sigue siendo manual. En Heimdall: respaldo = Codex `gpt-6.2-sol`, activado. Pruebas: `UsageLimitRecoveryWorker.test.ts`, el caso de candidatos en `ProjectionStore.test.ts` y una prueba de integración en `runtimeLayer.test.ts` (límite sin hora de reset → ejecución nueva en el proveedor de respaldo). No se probó con un límite real de Claude: el proveedor Replay no puede simularlo.
- _Cuotas:_ los agentes no ven la cuota restante (Usage no tiene herramienta MCP). La skill les prohíbe afirmar que la conocen.
- _Aislamiento:_ un hijo de `delegate_task` se ejecuta en la misma carpeta del proyecto y puede leer todo; `target.projectId` solo funciona con entornos vinculados. Por eso la regla es técnica y no de confianza: en repos privados no se delega a modelos gratuitos. Para aislarlos de verdad haría falta un entorno vinculado separado o una carpeta de proyecto sin el código privado.

**Prueba controlada (2026-12-09).** Proyecto público aparte (`Desktop/heimdall-prueba`) y un hilo nuevo con Claude Sonnet 5.5, **sin** escribir `$heimdall-router`. Petición: una herramienta CLI en Python que cuente palabras, con comparación previa de enfoques, pruebas y README. Claude aplicó la política por su cuenta:

| Tarea                                       | Agente                                   | Resultado                                                   |
| ------------------------------------------- | ---------------------------------------- | ----------------------------------------------------------- |
| Plan, `wordstats.py`, ejemplos, integración | Claude Sonnet 5.5 (líder)                | Hecho                                                       |
| Comparación de tokenización en español      | Gemini `gemini-4-hydrogen` (Antigravity) | Aceptada; Claude verificó en Python la afirmación sobre NFD |
| 23 pruebas `unittest`                       | Codex `gpt-6.2-sol`                      | Aceptadas sin cambios                                       |
| README con ejemplos                         | OpenCode `deepseek-v4.1-flash-free`      | Corregido por Claude (salida desalineada)                   |

Duración total: unos 4 minutos, con las tres delegaciones en paralelo. Las 23 pruebas pasan también al ejecutarlas fuera de Heimdall. Claude usó el modelo gratuito porque el proyecto se declaró público.

Consumo medible (**Usage**, justo después): Antigravity 79,1K tokens en la sesión; cuotas restantes: Claude 82 % de la sesión y 62 % semanal, Codex 97 % de la sesión, Gemini 97 % semanal. Los importes en dólares de **Usage** son precios de lista equivalentes, no cargos: todo corre con suscripciones. Los tokens de Claude y Codex de esta prueba aún no aparecían desglosados por día al revisarlo.

## Fase 4: Workspace y experiencia Claude Code (auditoría, 2026-12-09)

Auditoría antes de implementar, contra `docs/user/` y el código. Conclusión: T3 Code ya trae la mayor parte. Lo que falta es sobre todo **interfaz** para datos que el servidor ya tiene.

- **Ya operativo:** proyectos locales y clonados, ramas, worktrees, diffs, commits, push y pull, PRs, terminales integradas, explorador y editor de archivos, `/` (comandos reales del proveedor), `@` (archivos, hilos, proyectos, modelos), `#` (PRs), `$` (skills), adjuntos, modos de permiso (Supervised, Auto-accept edits, Auto, Full access y Plan), ventana de contexto y `/compact`, hilos persistentes, traspaso portátil, subagentes con panel **Agents**, **Usage**. Claude carga su configuración `user`, `project` y `local` (`settingSources` en `ClaudeAdapterV2.ts`), así que CLAUDE.md, hooks, plugins, comandos y subagentes propios funcionan sin código de Heimdall.
- **Oculto:** el gestor MCP (**Settings → Tools**: añadir, editar, quitar, activar, OAuth, importar de los agentes, por proyecto) solo aparece con **Labs → MCP gateway** (`settingsNavGroups` en `settingsSearch.ts`).
- **Datos sin interfaz:** el servidor ya descubre las skills de cada proveedor (`ServerProviderSkill`: nombre, descripción, ruta, ámbito, activa) y `disabledSkills` las oculta por entorno o proyecto. Solo se ven en el selector `$`; no hay página de skills.
- **No existe:** crear, editar, importar o exportar skills; estado y lista de herramientas de servidores MCP stdio; visor de CLAUDE.md o AGENTS.md; tablero global de agentes; elegir carpeta destino de un clon (por verificar); variables de entorno por proyecto.
- **Escritorio:** el diálogo nativo de Windows para elegir carpetas existe en la app Electron (`ElectronDialog.ts`), no en la web de desarrollo que usamos hoy.
- **Codex `node_repl` y `cua_repl`:** los dos apuntan a `%LOCALAPPDATA%\OpenAI\Codex\runtimes\cua_node\6ef99b3d04073aa7\`, que ya no existe; la app de escritorio de Codex se actualizó a otra carpeta del runtime (`5c41f77a7900391c` tiene `node_repl.exe`). `node_repl` está en `~/.codex/config.toml` y `cua_repl` en la caché del plugin `unified-computer-use`. Son rutas obsoletas escritas por la app de Codex, no fallos de Heimdall. No se tocó nada.

### Fase 4: implementado (2026-12-09)

- **Escritorio:** Heimdall se usa como app Electron (`vp run dev:desktop`, datos en `~/.t3/dev`). _Add project → Local folder_ abre el selector de carpetas de Windows. El servidor del escritorio no recarga código del servidor: tras cambiarlo hay que reiniciar `dev:desktop`.
- **A · GitHub:** _Add project → GitHub repository_ lista los 100 repos más recientes de la cuenta (`gh` o token), con filtro al escribir; elegir uno pasa al paso de carpeta de destino, que ya era editable. Capacidad opcional `listRepositories` en `SourceControlProvider` (solo GitHub, REST `user/repos`) y RPC `sourceControl.listRepositories`. El móvil sigue con `owner/repo` escrito a mano.
- **A · Carpeta nueva:** _Local folder_ con una ruta que no existe → _Create & Add_ crea la carpeta donde quieras.
- **B · Skills:** **Settings → Skills** lista cada skill con sus agentes, ruta, botón de carpeta e interruptor que escribe `disabledSkills` (lo aplican Claude, Codex y OpenCode). Usa `tools.list`, que ahora devuelve también `paths`. Solo web y escritorio. Textos traducidos a ES, DE, FR y PT-BR; el resto en inglés.
- **C · MCP:** **Settings → Tools** se ve siempre; ya no depende de _Labs → MCP gateway_, que solo hace falta para el inicio de sesión de servidores HTTP.
- **D · Instrucciones:** _Go to file_ (`Ctrl+P`) muestra primero el `CLAUDE.md` y `AGENTS.md` del proyecto; se abren en el visor y editor integrado.
- **E · Agentes:** sin cambios. La supervisión ya existe: sección _Working_ (hilos activos de todos los proyectos), panel _Agents_ por hilo, _Usage_ y la política Claude First con cambio automático a Codex.

**Pendiente tras la fase 4:** lo resuelto y lo que sigue pendiente está en la fase 5.

## Fase 5: skills, MCP, workspace y compatibilidad (2026-12-10)

- **Skills:** **Settings → Skills** crea, lee, edita, importa (carpeta local o repo de GitHub) y exporta skills. Distingue global y proyecto, y tiene interruptor por proyecto. El selector `$` del chat ya las ofrecía. `heimdall-router` llega a Claude por `--append-system-prompt-file`.
- **MCP:** **Settings → Tools** comprueba cada servidor (botón _Check_): lo arranca como un agente, lista sus herramientas y muestra versión, si pide inicio de sesión o por qué falla, con el final de su salida y las claves ocultas como `••••`. El menú lo apaga o enciende, y con un proyecto elegido arriba cada fila tiene su interruptor para ese proyecto. Servicio `McpServerProbe`, RPC `tools.probeMcpServer`.
- **Workspace:** _Open folder…_ en la paleta abre cualquier carpeta (selector nativo en escritorio). **Settings → Threads → New projects folder** elige dónde crea _New project_. Verificado: Claude trabaja en la carpeta del proyecto.
- **Compatibilidad con Claude Code:** el SDK carga `user`, `project` y `local` como la CLI. Verificado con datos reales: un CLAUDE.md del proyecto llega al modelo, y los comandos y skills de los plugins activos (compound-engineering y otros) aparecen en `/`. Hooks, permisos y subagentes salen del mismo runtime; Heimdall no los reconstruye.
- **Trampa de pruebas:** Claude Code no carga el CLAUDE.md de carpetas dentro de su directorio temporal (`%TEMP%\claude\...`), y un servidor de desarrollo arrancado desde una sesión de Claude Code hereda variables `CLAUDE_*` y `ANTHROPIC_*` que cambian su comportamiento. Para probar, quítalas antes de `vp run dev:desktop` y usa carpetas fuera de `%TEMP%`.

**Pendiente:** variables de entorno seguras por proyecto. Cada proveedor arranca sus sesiones de forma distinta (Codex comparte un proceso entre hilos) y las anulaciones por proyecto no tienen aún almacén de secretos; hacerlo bien es un bloque propio. Hoy existen variables por proveedor (**Settings → Providers**) y por servidor MCP, ambas en el almacén de secretos. El selector nativo de carpetas de _Open folder…_ no se probó a mano.

## Propuesta: centro de operaciones de agentes (sin implementar, se diseña con el usuario)

Una pantalla, no un panel decorativo: cada dato sale de algo que el servidor ya registra, y lo que no existe se muestra como "sin datos", nunca estimado.

| Bloque               | Qué muestra                                                                                                      | Fuente real                                                                          |
| -------------------- | ---------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| Jerarquía            | Claude como principal, Codex como segundo y los colaboradores (Gemini, OpenCode, Ollama), con su estado y modelo | Instancias de proveedor y su salud (`providers`), política Claude First de la fase 3 |
| Activos ahora        | Hilos con turno en curso, por proyecto, con agente, modelo y tiempo                                              | La sección _Working_ ya los calcula                                                  |
| Delegaciones         | Árbol tarea principal → `delegate_task` → resultado, con quién la hizo                                           | Hilos hijos que crea `OrchestratorMcpService.delegateTask`                           |
| Bloqueos             | Hilos esperando aprobación o respuesta, turnos fallidos, MCP que no conectan                                     | Estados de turno y aprobaciones; `McpServerProbe`                                    |
| Cambios de proveedor | Cuándo y por qué Claude pasó a Codex y la vuelta                                                                 | Eventos de la política de respaldo (fase 3)                                          |
| Uso                  | Tokens y coste por proveedor y proyecto                                                                          | `UsageService` (lee los transcritos)                                                 |
| Cuotas               | Restante y reinicio, solo si hay fuente configurada; si no, "sin datos"                                          | `usageLimitSources` (CLIProxy o HTTP) y los límites que informa cada proveedor       |
| Historial            | Hilos cerrados recientes con resultado y duración                                                                | Hilos asentados                                                                      |

Estética Bifröst: fondo oscuro, una franja de espectro como único acento y sin animaciones continuas. Preguntas para decidir juntos: si es una página propia o la portada de Heimdall, qué bloques van arriba, y si las acciones (detener, reintentar, cambiar de agente) viven aquí o solo enlazan al hilo.
