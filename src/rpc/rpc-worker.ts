import * as child_process from 'node:child_process';
import type { ChildProcess, ForkOptions } from 'node:child_process';
import * as process from 'node:process';

import type { RpcMethod, RpcRemoteMethod } from './types.js';
import { wrapRpc } from './wrap-rpc.js';

const WORKER_DATA_ENV_KEY = 'WORKER_DATA';

interface RpcWorkerBase {
  connect(): void;
  terminate(): void;
  readonly connected: boolean;
  readonly process: ChildProcess | undefined;
}
type RpcWorker<T extends RpcMethod = RpcMethod> = RpcWorkerBase & RpcRemoteMethod<T>;

function createRpcWorker<T extends RpcMethod>(
  modulePath: string,
  data: unknown,
  memoryLimit?: number,
): RpcWorker<T> {
  const options: ForkOptions = {
    env: {
      ...process.env,
      [WORKER_DATA_ENV_KEY]: JSON.stringify(data || {}),
    },
    // Avoid inheriting TTY stdio fds so exiting workers cannot call
    // tcsetattr/TCSETS via Node's ResetStdio and clobber the parent shell's termios.
    stdio: ['ignore', 'pipe', 'pipe', 'ipc'],
    serialization: 'advanced',
  };
  if (memoryLimit) {
    options.execArgv = [`--max-old-space-size=${memoryLimit}`];
  }
  let childProcess: ChildProcess | undefined;
  let remoteMethod: RpcRemoteMethod<T> | undefined;

  const worker: RpcWorkerBase = {
    connect() {
      if (childProcess && !childProcess.connected) {
        childProcess.kill('SIGTERM');
        childProcess = undefined;
        remoteMethod = undefined;
      }
      if (!childProcess?.connected) {
        childProcess = child_process.fork(modulePath, options);
        childProcess.stdout?.pipe(process.stdout, { end: false });
        childProcess.stderr?.pipe(process.stderr, { end: false });
        remoteMethod = wrapRpc<T>(childProcess);
      }
    },
    terminate() {
      if (childProcess) {
        childProcess.stdout?.unpipe(process.stdout);
        childProcess.stderr?.unpipe(process.stderr);
        childProcess.kill('SIGTERM');
        childProcess = undefined;
        remoteMethod = undefined;
      }
    },
    get connected() {
      return Boolean(childProcess?.connected);
    },
    get process() {
      return childProcess;
    },
  };

  return Object.assign((...args: unknown[]) => {
    if (!worker.connected) {
      // try to auto-connect
      worker.connect();
    }

    if (!remoteMethod) {
      return Promise.reject('Worker is not connected - cannot perform RPC.');
    }

    return remoteMethod(...args);
  }, worker) as RpcWorker<T>;
}
function getRpcWorkerData(): unknown {
  return JSON.parse(process.env[WORKER_DATA_ENV_KEY] || '{}');
}

export { createRpcWorker, getRpcWorkerData };

export type { RpcWorker };
