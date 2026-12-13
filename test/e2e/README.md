# End-to-end test architecture

The active end-to-end suite uses Rstest as the runner and tests the plugin
through Rspack's Node API. Playwright is reserved for behavior that only a real
browser can prove, currently the asynchronous Rsbuild error overlay.

## Test design

- `fixtures/` contains immutable source fixtures.
- `helpers/fixture.ts` copies every fixture to a unique, canonical temporary
  directory. Tests never mutate checked-in fixtures or share build output.
- `helpers/rspack.ts` exposes compilation, watch, cleanup, stats, and structured
  plugin-hook recorders. Tests assert issue codes and lifecycle events instead
  of parsing terminal output.
- `with-rspack/` covers compiler and TypeScript integration.
- `with-rsbuild/` covers Rsbuild behavior, including the browser overlay.
- `package-contract.test.ts` installs the packed plugin in a temporary consumer,
  loads it with ESM and CommonJS, runs both workers in async watch mode and
  type-checks its public API.

Run the suite with:

```bash
pnpm test:e2e:setup # only required on a fresh checkout
pnpm test:e2e
```

## Legacy coverage mapping

| Legacy area                                    | Current coverage                                                  |
| ---------------------------------------------- | ----------------------------------------------------------------- |
| Published type definitions                     | `package-contract.test.ts`                                        |
| TypeScript config reload and overwrite         | `with-rspack/config.test.ts`                                      |
| Independent `context`, `configFile`, and `cwd` | `with-rspack/config.test.ts`                                      |
| Custom formatter                               | `with-rspack/config.test.ts` plus formatter unit tests            |
| SolutionBuilder modes and project propagation  | `with-rspack/build-and-emit.test.ts`, `with-rspack/watch.test.ts` |
| TypeScript tracing                             | `with-rspack/tracing.test.ts`                                     |
| Watch add/change/delete/restore                | `with-rspack/watch.test.ts`                                       |
| Incremental `package.json` handling            | `with-rspack/watch.test.ts`                                       |
| Production output and declaration emission     | `with-rspack/build-and-emit.test.ts`                              |
| `ts-loader` and Babel transpilation            | `with-rspack/loader-compat.test.ts`                               |
| TypeScript version compatibility               | `with-rspack/version-compat.test.ts`                              |
| Asynchronous dev-server overlay                | `with-rsbuild/overlay.test.ts`                                    |
| Worker OOM messaging and restart               | deterministic hook and RPC unit tests                             |

The suite targets Rspack 2 and omits the legacy Webpack Node API and version matrix.
