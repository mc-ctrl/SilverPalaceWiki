/**
 * Silver Palace Combat Simulator — Unified Dedicated Web Worker (P5 + M3a + M5b)
 *
 * Serves both as the resident Primary Worker (W0: INIT_PACK, ENSURE_SHARDS,
 * RUN_SIMULATION, GET_EVENT_DETAIL, GET_PACK_SNAPSHOT) and as on-demand Auxiliary
 * Compute Workers (W1..W3: HYDRATE_PACK_SNAPSHOT, RUN_MC_CHUNK, RUN_EVAL_BATCH,
 * CANCEL_JOB) with Transferable ArrayBuffers and zero COOP/COEP requirements.
 */

import {
  createCombatWorkerMessageHandler,
  type WorkerRequest,
  type WorkerResponse,
} from '../../combat/index.ts';

import { fetchCombatJson as fetchJson } from '../../combat/fetch.ts';

function post(msg: WorkerResponse, transfer?: ArrayBuffer[]): void {
  if (transfer && transfer.length > 0) {
    (self as unknown as { postMessage(m: unknown, t: Transferable[]): void }).postMessage(
      msg,
      transfer,
    );
  } else {
    (self as unknown as { postMessage(m: unknown): void }).postMessage(msg);
  }
}

const runtime = createCombatWorkerMessageHandler({
  fetchJson,
  postMessage: post,
  ringCapacity: 8,
});

self.addEventListener('message', (event: MessageEvent<WorkerRequest>) => {
  runtime.handleMessage(event.data);
});
