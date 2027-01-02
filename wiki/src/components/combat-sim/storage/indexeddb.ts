/**
 * Silver Palace Combat Simulator — Pure Browser IndexedDB Persistence (Phase C3)
 *
 * Manages 3 local object stores with automatic schema migration and seamless
 * fallback to localStorage/in-memory when IndexedDB is unavailable:
 * - `player_boxes`: Multi-profile player warehouses (Quick & Exact modes)
 * - `saved_rotations`: Saved named rotation snapshots (auto-migrates Phase B1 localStorage)
 * - `draft_protect`: Safe draft backup mirror
 */

import { parsePlayerBoxProfileJson } from '../../../combat/player-box.ts';
import type { CombatScenario, PlayerBoxProfile } from '../../../combat/index.ts';

const DB_NAME = 'sp-combat-sim-db';
const DB_VERSION = 1;

const STORE_BOXES = 'player_boxes';
const STORE_ROTATIONS = 'saved_rotations';
const STORE_DRAFTS = 'draft_protect';

const LEGACY_LIBRARY_KEY = 'sp-combat-sim-library-v1';
const FALLBACK_BOXES_KEY = 'sp-combat-sim-boxes-v1';

export interface SavedRotationEntry {
  readonly id: string;
  readonly title: string;
  readonly savedAt: string;
  readonly rosterIds: readonly string[];
  readonly durationMs: number;
  readonly dps: number | null;
  readonly author?: string;
  readonly note?: string;
  readonly tags?: readonly string[];
  readonly scenario: CombatScenario;
}

let dbPromise: Promise<IDBDatabase | null> | null = null;
let migratedLegacyLibrary = false;

function hasIndexedDb(): boolean {
  return typeof indexedDB !== 'undefined' && typeof indexedDB.open === 'function';
}

function openCombatSimDb(): Promise<IDBDatabase | null> {
  if (!hasIndexedDb()) return Promise.resolve(null);
  if (dbPromise) return dbPromise;

  dbPromise = new Promise<IDBDatabase | null>((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_BOXES)) {
          db.createObjectStore(STORE_BOXES, { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains(STORE_ROTATIONS)) {
          db.createObjectStore(STORE_ROTATIONS, { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains(STORE_DRAFTS)) {
          db.createObjectStore(STORE_DRAFTS, { keyPath: 'key' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return dbPromise;
}

function readLocalJson<T>(key: string, fallback: T): T {
  if (typeof localStorage === 'undefined') return fallback;
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeLocalJson(key: string, value: unknown): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore quota / private-browsing error
  }
}

async function idbGetAll<T>(storeName: string): Promise<T[] | null> {
  const db = await openCombatSimDb();
  if (!db) return null;
  return new Promise<T[] | null>((resolve) => {
    try {
      const tx = db.transaction(storeName, 'readonly');
      const req = tx.objectStore(storeName).getAll();
      req.onsuccess = () => resolve((req.result as T[]) ?? []);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function idbPut<T>(storeName: string, value: T): Promise<boolean> {
  const db = await openCombatSimDb();
  if (!db) return false;
  return new Promise<boolean>((resolve) => {
    try {
      const tx = db.transaction(storeName, 'readwrite');
      tx.objectStore(storeName).put(value);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

async function idbDelete(storeName: string, key: string): Promise<boolean> {
  const db = await openCombatSimDb();
  if (!db) return false;
  return new Promise<boolean>((resolve) => {
    try {
      const tx = db.transaction(storeName, 'readwrite');
      tx.objectStore(storeName).delete(key);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

// ── Player Box Profiles API ──────────────────────────────────────────────────

function readBoxRows(): PlayerBoxProfile[] {
  if (typeof localStorage === 'undefined') return [];
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(FALLBACK_BOXES_KEY);
    if (raw === null) return [];
    const rows: unknown = JSON.parse(raw);
    if (Array.isArray(rows)) return rows;
  } catch {
    if (raw === null) return [];
  }
  // Persist the exact source text before any fallback save can replace a malformed collection.
  localStorage.setItem(`${FALLBACK_BOXES_KEY}:backup:raw`, raw);
  return [];
}

export async function listPlayerBoxProfiles(): Promise<PlayerBoxProfile[]> {
  const rows = await idbGetAll<PlayerBoxProfile>(STORE_BOXES);
  const records = rows ?? readBoxRows();
  const valid: PlayerBoxProfile[] = [];
  if (!Array.isArray(records)) return valid;
  for (const record of records) {
    const result = parsePlayerBoxProfileJson(JSON.stringify(record));
    if (result.ok && result.profile) valid.push(result.profile);
    else {
      // Never rewrite the source row during migration. Keep a recovery copy for subsequent saves.
      writeLocalJson(`${FALLBACK_BOXES_KEY}:backup:${record?.id ?? 'unknown'}`, record);
    }
  }
  return valid.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export async function savePlayerBoxProfile(profile: PlayerBoxProfile): Promise<void> {
  const ok = await idbPut(STORE_BOXES, profile);
  if (!ok) {
    const prev = readBoxRows();
    const next = [profile, ...prev.filter((p) => p?.id !== profile.id)].slice(0, 20);
    writeLocalJson(FALLBACK_BOXES_KEY, next);
  }
}

export async function deletePlayerBoxProfile(profileId: string): Promise<void> {
  const ok = await idbDelete(STORE_BOXES, profileId);
  if (!ok) {
    const prev = readBoxRows();
    writeLocalJson(
      FALLBACK_BOXES_KEY,
      prev.filter((p) => p?.id !== profileId),
    );
  }
}

// ── Saved Rotations API (with seamless legacy localStorage migration) ────────

export async function listSavedRotations(): Promise<SavedRotationEntry[]> {
  const rows = await idbGetAll<SavedRotationEntry>(STORE_ROTATIONS);
  if (rows !== null) {
    if (!migratedLegacyLibrary) {
      migratedLegacyLibrary = true;
      const legacy = readLocalJson<SavedRotationEntry[]>(LEGACY_LIBRARY_KEY, []);
      if (Array.isArray(legacy) && legacy.length > 0) {
        const existingIds = new Set(rows.map((r) => r.id));
        for (const item of legacy) {
          if (item && typeof item.id === 'string' && !existingIds.has(item.id)) {
            await idbPut(STORE_ROTATIONS, item);
            rows.push(item);
          }
        }
      }
    }
    return [...rows].sort((a, b) => b.savedAt.localeCompare(a.savedAt));
  }
  const fallback = readLocalJson<SavedRotationEntry[]>(LEGACY_LIBRARY_KEY, []);
  return Array.isArray(fallback) ? fallback : [];
}

export async function saveRotationEntry(entry: SavedRotationEntry): Promise<void> {
  const ok = await idbPut(STORE_ROTATIONS, entry);
  // Mirror to legacy localStorage key for cross-tab compatibility
  const prev = readLocalJson<SavedRotationEntry[]>(LEGACY_LIBRARY_KEY, []);
  const next = [entry, ...prev.filter((p) => p.id !== entry.id)].slice(0, 50);
  writeLocalJson(LEGACY_LIBRARY_KEY, next);
  if (!ok) return;
}

export async function deleteRotationEntry(id: string): Promise<void> {
  await idbDelete(STORE_ROTATIONS, id);
  const prev = readLocalJson<SavedRotationEntry[]>(LEGACY_LIBRARY_KEY, []);
  writeLocalJson(
    LEGACY_LIBRARY_KEY,
    prev.filter((p) => p.id !== id),
  );
}

// ── Draft Protection Mirror API ──────────────────────────────────────────────

export async function saveDraftMirror(key: string, payload: string): Promise<void> {
  await idbPut(STORE_DRAFTS, { key, payload, updatedAt: Date.now() });
}
