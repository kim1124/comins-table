// Build isolated checker fixtures from the pinned repository evidence, never node_modules.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const repository = fileURLToPath(new URL('..', import.meta.url));
export const iconEvidence = JSON.parse(readFileSync(join(repository, 'test/fixtures/icon-license/provenance.json'), 'utf8'));
export const iconLicense = readFileSync(join(repository, iconEvidence.licenseFile.path), 'utf8');
export const iconNotice = readFileSync(join(repository, iconEvidence.noticeFile), 'utf8');
export function writeIconFixture(root) {
  for (const path of [
    'test/fixtures/icon-license/provenance.json', iconEvidence.sourceModule.path,
    iconEvidence.sourceFixture.path, iconEvidence.shapeFixture.path, iconEvidence.licenseFile.path,
  ]) {
    const target = join(root, path);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, readFileSync(join(repository, path)));
  }
  for (const use of iconEvidence.uses) {
    const target = join(root, use.path);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, `export const fixtureUses = ${JSON.stringify(use.exports)};\n`);
  }
  writeFileSync(join(root, 'THIRD_PARTY_NOTICES.md'), iconNotice);
}
