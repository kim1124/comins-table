import { createTableTransferRegistry } from '../browser/table-transfer';
import type { VueTransferCoordinator, Snapshot } from './transfer-types';
export function createCominsTableTransferCoordinator<T extends object, TGroup = unknown>(options:VueTransferCoordinator<T, TGroup>['options']):VueTransferCoordinator<T, TGroup>{return {registry:createTableTransferRegistry<Snapshot<T, TGroup>>(),options};}
