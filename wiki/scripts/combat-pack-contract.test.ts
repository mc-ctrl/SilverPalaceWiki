import assert from 'node:assert/strict';
import test from 'node:test';
import { loadCombatPackFromDisk } from './combat-cli.ts';
import { validateManifest } from '../src/combat/contracts.ts';

test('staged combat pack: hashes, versions, entity IDs and damage references', () => {
  const { manifest, core, affixIr, chars, enemies } = loadCombatPackFromDisk();
  const report = validateManifest(manifest);
  assert.ok(report.ok, JSON.stringify(report.issues));
  assert.equal(core.rulesVersion, manifest.rulesVersion);
  for (const shard of [core, affixIr, ...Object.values(chars), ...Object.values(enemies)])
    assert.equal(shard.schemaVersion, manifest.schemaVersion);
  for (const [id, enemy] of Object.entries(enemies)) assert.equal(id, enemy.enemyId);
  const check = (id: number | null | undefined, path: string) => {
    if (id && id > 0) assert.ok(core.attacks[id], path + ' -> missing attack ' + id);
  };
  for (const [id, char] of Object.entries(chars)) {
    assert.equal(id, char.characterId);
    for (const a of char.actions)
      for (const s of a.states)
        for (const hit of s.attacks ?? []) check(hit.damageId, [id, a.slug, s.state].join('/'));
  }
  for (const [id, summon] of Object.entries(core.summons ?? {})) {
    check(summon.damageId, id);
    check(summon.onSpawnDamageId, id);
    check(summon.onDespawnDamageId, id);
  }
});
