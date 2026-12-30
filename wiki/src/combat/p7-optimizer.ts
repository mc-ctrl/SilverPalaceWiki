/**
 * P7.3 Compatibility Re-Export Wrapper.
 *
 * The automatic rotation optimizer has graduated to production in `./optimizer.ts`
 * (M5c) and is exported by `./index.ts`. This thin re-export preserves full
 * backward compatibility for P7 research tests (`combat-p7.test.ts`) and scripts.
 */

export * from './optimizer.ts';
export { buildPrecomputedSimOptions } from './runtime.ts';
export {
  executeMonteCarloChunk,
  mergeMonteCarloChunks,
  partitionMonteCarloJobs,
  type MonteCarloChunkJob,
  type MonteCarloChunkResult,
} from './worker-protocol.ts';
