import type * as rspack from '@rspack/core';

import type { FilesChange } from '../files-change.js';
import { aggregateFilesChanges, consumeFilesChange } from '../files-change.js';
import { isContentMapperFile, type FilesMatch } from '../files-match.js';
import { getInfrastructureLogger } from '../infrastructure-logger.js';
import type { TsCheckerRspackPluginConfig } from '../plugin-config.js';
import { getPluginHooks } from '../plugin-hooks.js';
import { issuesPool } from '../plugin-pools.js';
import type { TsCheckerRspackPluginState } from '../plugin-state.js';
import { assertTypeScriptGoExecutable } from '../typescript/type-script-support.js';
import { AbortError } from '../utils/async/abort-error.js';
import {
  getTypeScriptGoDependencies,
  isTypeScriptGoIssue,
  isTypeScriptGoStatsError,
  runTypeScriptGo,
  shouldRefreshTypeScriptGoDependencies,
  toComparisonPath,
} from '../typescript/type-script-go-runner.js';

import { interceptDoneToGetDevServerTap } from './intercept-done-to-get-dev-server-tap.js';
import { reportCheckerError } from './report-checker-error.js';
import { tapAfterCompileToGetIssues } from './tap-after-compile-to-get-issues.js';
import { tapDoneToAsyncGetIssues } from './tap-done-to-async-get-issues.js';

const hiddenTypeScriptGoErrors = Symbol('hiddenTypeScriptGoErrors');
const STYLE_FILE = /\.(css|scss|sass|less|styl)$/i;

type StatsCompilationWithHiddenErrors = Record<PropertyKey, any>;

type ErrorsInChildrenPrintContext = {
  compilation: StatsCompilationWithHiddenErrors;
  red: (value: string) => string;
};

type StatsFilterHook = {
  tap: (name: string, fn: (error: unknown) => false | undefined) => void;
};

type StatsPrintHook<TContext> = {
  tap: (name: string, fn: (_: unknown, context: TContext) => string | undefined) => void;
};

function getStatsFilterHook(hook: unknown): StatsFilterHook {
  return hook as StatsFilterHook;
}

function getStatsPrintHook<TContext>(hook: unknown): StatsPrintHook<TContext> {
  return hook as StatsPrintHook<TContext>;
}

function tapStartToRunTypeScriptGo(
  compiler: rspack.Compiler,
  config: TsCheckerRspackPluginConfig,
  state: TsCheckerRspackPluginState,
) {
  const hooks = getPluginHooks(compiler);
  const { log, debug } = getInfrastructureLogger(compiler);
  let assertTypeScriptGoExecutablePromise: Promise<void> | undefined;
  let dependenciesPromise: Promise<FilesMatch> | undefined;
  let dependenciesCacheGeneration = 0;
  let canReuseIssues = false;

  const assertTypeScriptGoExecutableOnce = async () => {
    try {
      if (!assertTypeScriptGoExecutablePromise) {
        assertTypeScriptGoExecutablePromise = assertTypeScriptGoExecutable(config.typescript);
      }
      await assertTypeScriptGoExecutablePromise;
    } catch (error) {
      assertTypeScriptGoExecutablePromise = undefined;
      throw error;
    }
  };

  compiler.hooks.run.tapPromise('TsCheckerRspackPlugin', async () => {
    if (!state.initialized) {
      await assertTypeScriptGoExecutableOnce();

      debug('Initializing tsgo for single run (not async).');
      state.initialized = true;

      state.watching = false;
      tapAfterCompileToGetIssues(compiler, config, state);
    }
  });

  compiler.hooks.watchRun.tapPromise('TsCheckerRspackPlugin', async () => {
    if (!state.initialized) {
      await assertTypeScriptGoExecutableOnce();

      state.initialized = true;

      state.watching = true;
      if (config.typescript.build && config.typescript.mode === 'write-references') {
        state.emittedFiles = new Map();
      }
      if (config.async) {
        debug('Initializing tsgo for watch run (async).');

        tapDoneToAsyncGetIssues(compiler, config, state);
        interceptDoneToGetDevServerTap(compiler, config, state);
      } else {
        debug('Initializing tsgo for watch run (not async).');

        tapAfterCompileToGetIssues(compiler, config, state);
      }
    }
  });

  compiler.hooks.compilation.tap('TsCheckerRspackPlugin', async (compilation) => {
    if (compilation.compiler !== compiler) {
      // run only for the compiler that the plugin was registered for
      return;
    }

    compilation.hooks.statsFactory.tap('TsCheckerRspackPlugin', (stats) => {
      const errorsFilter = getStatsFilterHook(stats.hooks.filter.for('compilation.errors'));

      errorsFilter.tap('TsCheckerRspackPlugin', (error) =>
        isTypeScriptGoStatsError(error) ? false : undefined,
      );

      stats.hooks.result
        .for('compilation')
        .tap('TsCheckerRspackPlugin', (statsCompilation, context) => {
          const hiddenErrorsCount =
            context.cachedGetErrors?.(context.compilation).filter(isTypeScriptGoStatsError)
              .length || 0;

          if (hiddenErrorsCount) {
            Object.defineProperty(statsCompilation, hiddenTypeScriptGoErrors, {
              value: hiddenErrorsCount,
            });
          }

          return statsCompilation;
        });
    });

    compilation.hooks.statsPrinter.tap('TsCheckerRspackPlugin', (stats) => {
      const errorsInChildrenPrinter = getStatsPrintHook<ErrorsInChildrenPrintContext>(
        stats.hooks.print.for('compilation.errorsInChildren!'),
      );

      errorsInChildrenPrinter.tap('TsCheckerRspackPlugin', (_, { compilation, red }) => {
        const hiddenErrorsCount = compilation[hiddenTypeScriptGoErrors] || 0;

        if (
          !hiddenErrorsCount ||
          compilation.children ||
          !compilation.errorsCount ||
          !compilation.errors
        ) {
          return undefined;
        }

        const childErrorsCount =
          compilation.errorsCount - compilation.errors.length - hiddenErrorsCount;

        if (childErrorsCount <= 0) {
          return '';
        }

        const childErrorsLabel = childErrorsCount === 1 ? 'ERROR' : 'ERRORS';
        const childErrorsMessage =
          `${childErrorsCount} ${childErrorsLabel} in child compilations ` +
          "(Use 'stats.children: true' resp. '--stats-children' for more details)";

        return red(childErrorsMessage);
      });
    });

    let filesChange: FilesChange = state.watching ? consumeFilesChange(compiler) : {};
    const changedFiles = [...(filesChange.changedFiles || []), ...(compiler.modifiedFiles || [])];
    const dependencyPaths = new Set(
      state.lastDependencies?.files.map((file) => toComparisonPath(file)),
    );

    if (
      state.watching &&
      canReuseIssues &&
      state.lastDependencies &&
      hooks.start.taps.length === 0 &&
      !filesChange.deletedFiles?.length &&
      !compiler.removedFiles?.size &&
      changedFiles.length > 0 &&
      changedFiles.every(
        (file) =>
          STYLE_FILE.test(file) &&
          !dependencyPaths.has(toComparisonPath(file)) &&
          !isContentMapperFile(file, state.lastDependencies!.contentMappers),
      )
    ) {
      debug('Reusing tsgo issues for style-only changes.');
      // A fresh promise prevents older compilations from reporting the reused check again.
      state.issuesPromise = state.issuesPromise.then((issues) => issues);
      return;
    }

    canReuseIssues = false;
    const iteration = ++state.iteration;

    // Reference builds must finish so their complete output list can be collected.
    if (state.abortController && !state.emittedFiles) {
      debug(`Aborting tsgo iteration ${iteration - 1}.`);
      state.abortController.abort();
    }

    if (state.watching) {
      // This mirrors the existing reporter infrastructure log and is only visible
      // when infrastructureLogging enables TsCheckerRspackPlugin logs.
      log(
        [
          'Calling tsgo for incremental check.',
          `  Changed files: ${JSON.stringify(filesChange.changedFiles)}`,
          `  Deleted files: ${JSON.stringify(filesChange.deletedFiles)}`,
        ].join('\n'),
      );
    } else {
      log('Calling tsgo for single check.');
    }

    const cacheGeneration = ++dependenciesCacheGeneration;
    const startPromise = hooks.start.promise(filesChange, compilation);
    const currentDependenciesPromise = startPromise.then((nextFilesChange) => {
      if (cacheGeneration !== dependenciesCacheGeneration) {
        return undefined;
      }

      if (
        state.watching &&
        dependenciesPromise &&
        !shouldRefreshTypeScriptGoDependencies(state.lastDependencies, nextFilesChange)
      ) {
        debug(`Reusing cached tsgo dependencies, iteration ${iteration}.`);
        return dependenciesPromise;
      }

      const nextDependenciesPromise = getTypeScriptGoDependencies(config.typescript);
      if (state.watching) {
        dependenciesPromise = nextDependenciesPromise;
        void nextDependenciesPromise.catch(() => {
          if (dependenciesPromise === nextDependenciesPromise) {
            dependenciesPromise = undefined;
            canReuseIssues = false;
          }
        });
      }
      return nextDependenciesPromise;
    });
    state.dependenciesPromise = currentDependenciesPromise;

    filesChange = await startPromise;
    let aggregatedFilesChange = filesChange;
    if (state.aggregatedFilesChange) {
      aggregatedFilesChange = aggregateFilesChanges([aggregatedFilesChange, filesChange]);
      debug(
        [
          `Aggregating with previous files change, iteration ${iteration}.`,
          `  Changed files: ${JSON.stringify(aggregatedFilesChange.changedFiles)}`,
          `  Deleted files: ${JSON.stringify(aggregatedFilesChange.deletedFiles)}`,
        ].join('\n'),
      );
    }
    state.aggregatedFilesChange = aggregatedFilesChange;

    canReuseIssues = true;
    state.issuesPromise = (state.issuesPromise || Promise.resolve())
      .catch(() => undefined)
      .then(() => {
        if (iteration !== state.iteration) {
          return undefined;
        }

        const abortController = new AbortController();
        state.abortController = abortController;
        debug(`Submitting tsgo to the pool, iteration ${iteration}.`);
        return issuesPool
          .submit(async (signal) => {
            try {
              if (iteration !== state.iteration) return undefined;
              debug(`Running tsgo, iteration ${iteration}.`);
              const issues = await runTypeScriptGo(
                config.typescript,
                config.logger,
                config.issue.defaultSeverity,
                signal,
                state.emittedFiles,
                currentDependenciesPromise,
              );
              // Superseded reference builds finish emitting, but their issues are stale.
              if (iteration !== state.iteration) return undefined;
              if (state.aggregatedFilesChange === aggregatedFilesChange) {
                state.aggregatedFilesChange = undefined;
              }
              if (state.abortController === abortController) {
                if (issues.some(isTypeScriptGoIssue)) {
                  canReuseIssues = false;
                }
                state.abortController = undefined;
              }
              return issues;
            } finally {
              debug(`tsgo finished its job, iteration ${iteration}.`);
            }
          }, abortController.signal)
          .catch((error) => {
            if (error instanceof AbortError && abortController.signal.aborted) {
              return undefined;
            }
            if (state.abortController === abortController) {
              canReuseIssues = false;
            }
            reportCheckerError(error, compilation, config, state);
            return undefined;
          });
      });
  });

  const abortTypeScriptGo = () => {
    ++state.iteration;
    if (state.abortController) {
      debug('Compiler is going to close - terminating tsgo...');
      state.abortController.abort();
      state.abortController = undefined;
    }
  };

  compiler.hooks.watchClose.tap('TsCheckerRspackPlugin', () => {
    canReuseIssues = false;
    dependenciesCacheGeneration++;
    dependenciesPromise = undefined;
    abortTypeScriptGo();
  });

  compiler.hooks.failed.tap('TsCheckerRspackPlugin', () => {
    canReuseIssues = false;
    dependenciesCacheGeneration++;
    dependenciesPromise = undefined;
    if (!state.watching) {
      abortTypeScriptGo();
    }
  });
}

export { tapStartToRunTypeScriptGo };
