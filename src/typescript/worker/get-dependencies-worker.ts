import type { FilesChange } from '../../files-change.js';
import type { FilesMatch } from '../../files-match.js';
import { exposeRpc } from '../../rpc/index.js';

import {
  didConfigFileChanged,
  didDependenciesProbablyChanged,
  invalidateConfig,
} from './lib/config.js';
import { getDependencies, invalidateDependencies } from './lib/dependencies.js';
import { system } from './lib/system.js';

const getDependenciesWorker = (change: FilesChange): FilesMatch => {
  system.invalidateCache();

  if (didConfigFileChanged(change) || didDependenciesProbablyChanged(getDependencies(), change)) {
    invalidateConfig();
    invalidateDependencies();
  }

  return getDependencies();
};

exposeRpc(getDependenciesWorker);
export type GetDependenciesWorker = typeof getDependenciesWorker;
