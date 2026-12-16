import path from 'node:path';

import { createRpcWorker, RpcExitError } from 'src/rpc';

describe('rpc/rpc-worker', () => {
  it('starts a fresh process for the next request after a worker exits', async () => {
    const worker = createRpcWorker<(action: 'pid' | 'exit') => number>(
      path.resolve(process.cwd(), 'test/unit/rpc/fixtures/restart-worker.cjs'),
      {},
    );

    try {
      const firstPid = await worker('pid');
      await expect(worker('exit')).rejects.toBeInstanceOf(RpcExitError);

      const secondPid = await worker('pid');
      expect(secondPid).not.toBe(firstPid);
      await expect(worker('exit')).rejects.toBeInstanceOf(RpcExitError);
    } finally {
      worker.terminate();
    }
  });

  it('does not inherit TTY stdio handles in the worker process', async () => {
    const worker = createRpcWorker<
      (action: 'stdio') => {
        stdinIsTTY: boolean;
        stdoutIsTTY: boolean;
        stderrIsTTY: boolean;
      }
    >(path.resolve(process.cwd(), 'test/unit/rpc/fixtures/restart-worker.cjs'), {});

    try {
      const stdio = await worker('stdio');
      expect(stdio).toEqual({
        stdinIsTTY: false,
        stdoutIsTTY: false,
        stderrIsTTY: false,
      });
    } finally {
      worker.terminate();
    }
  });

  it('forwards worker output without adding listeners to parent stdio or truncating on terminate', async () => {
    const stdoutListenerCount = (event: string) => process.stdout.listenerCount(event);
    const stderrListenerCount = (event: string) => process.stderr.listenerCount(event);
    const events = ['drain', 'error', 'close', 'finish', 'unpipe'];
    const beforeStdout = events.map(stdoutListenerCount);
    const beforeStderr = events.map(stderrListenerCount);

    let received = '';
    const writeSpy = rstest.spyOn(process.stdout, 'write').mockImplementation((chunk) => {
      received += String(chunk);
      return true;
    });

    const worker = createRpcWorker<(action: 'write', size: number) => number>(
      path.resolve(process.cwd(), 'test/unit/rpc/fixtures/restart-worker.cjs'),
      {},
    );

    const payloadSize = 256 * 1024;
    try {
      await worker('write', payloadSize);
      expect(events.map(stdoutListenerCount)).toEqual(beforeStdout);
      expect(events.map(stderrListenerCount)).toEqual(beforeStderr);
      worker.terminate();
      await rstest.waitFor(() => {
        expect(received.length).toBe(payloadSize);
      });
    } finally {
      worker.terminate();
      writeSpy.mockRestore();
    }
  });
});
