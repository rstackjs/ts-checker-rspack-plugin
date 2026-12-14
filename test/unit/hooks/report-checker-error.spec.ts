import type { Compilation } from '@rspack/core';

import { reportCheckerError } from 'src/hooks/report-checker-error';
import { createPluginState } from 'src/plugin-state';
import { RpcExitError } from 'src/rpc';
import { AbortError } from 'src/utils/async/abort-error';

function setup(watching: boolean, async: boolean) {
  const compilation = { compiler: {}, errors: [] } as unknown as Compilation;
  const logger = { error: rs.fn(), log: rs.fn() };
  const config = { async, logger };
  const state = createPluginState();
  state.watching = watching;
  return { compilation, config, state, logger };
}

describe('hooks/report-checker-error', () => {
  it.each([
    { watching: false, async: true },
    { watching: true, async: false },
  ])(
    'reports failures to the compilation (watching: $watching, async: $async)',
    ({ watching, async }) => {
      const { compilation, config, state, logger } = setup(watching, async);

      reportCheckerError('checker failed', compilation, config, state);

      expect(compilation.errors).toEqual([new Error('checker failed')]);
      expect(logger.error).not.toHaveBeenCalled();
    },
  );

  it('ignores canceled checks', () => {
    const { compilation, config, state, logger } = setup(true, false);

    reportCheckerError(new AbortError(), compilation, config, state);

    expect(compilation.errors).toEqual([]);
    expect(logger.error).not.toHaveBeenCalled();
  });

  it.each([
    {
      signal: 'SIGTERM',
      expected: 'Issues checking service aborted - probably out of memory.',
    },
    {
      signal: 'SIGINT',
      expected: 'Issues checking service interrupted - If running in a docker container',
    },
  ])('logs actionable worker exit guidance for $signal', ({ signal, expected }) => {
    const { compilation, config, state, logger } = setup(true, true);

    reportCheckerError(new RpcExitError('worker exited', null, signal), compilation, config, state);

    expect(compilation.errors).toEqual([]);
    expect(logger.error).toHaveBeenNthCalledWith(1, 'RpcExitError: worker exited');
    expect(logger.error).toHaveBeenNthCalledWith(2, expect.stringContaining(expected));
    expect(logger.error).toHaveBeenNthCalledWith(2, expect.stringContaining('memoryLimit'));
  });
});
