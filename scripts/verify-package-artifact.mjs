import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, isAbsolute, posix, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { API } from 'typescript/unstable/sync';
import { SyntaxKind } from 'typescript/unstable/ast';
import { inspectVueGraph } from './check-vue-boundary.mjs';
import { unpackTrustedArtifact } from './check-core-boundary.mjs';

const FAILURE = 'package-artifact-check: failed\n';
const licenseChecker = fileURLToPath(new URL('./check-licenses.mjs', import.meta.url));
const radixIcons = '@radix-ui/react-icons';
const publicDeclarations = [
  'dist/clipboard.d.ts',
  'dist/core.d.ts',
  'dist/index.d.ts',
  'dist/selection.d.ts',
];

function normalize(value) {
  const path = value.replaceAll('\\', '/').replace(/^\.\//, '').replace(/\/$/, '');
  if (!path || isAbsolute(path) || path.split('/').includes('..') || /[*?[\]]/.test(path)) {
    throw new Error('invalid path');
  }
  return path;
}

function covered(path, roots) {
  return path === 'package.json'
    || /^licen[cs]e(?:\.[a-z0-9]+)?$/i.test(path)
    || roots.some((root) => path === root || path.startsWith(`${root}/`));
}

function readPackedFile(filename, path) {
  return execFileSync('tar', ['-xOzf', filename, `package/${path}`], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  });
}

function inspectPublicDeclarations(filename, paths, destination, vueEntry) {
  const declarations = paths.filter((path) => /^dist\/.*\.d\.ts$/.test(path));
  for (const path of declarations) {
    const target = resolve(destination, 'declarations', path);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, readPackedFile(filename, path));
  }
  const api = new API();
  const snapshot = api.updateSnapshot({ openFiles: declarations.map((path) => resolve(destination, 'declarations', path)) });
  const visited = new Set();
  function visit(path) {
    if (visited.has(path)) return;
    if (!declarations.includes(path)) throw new Error('unresolved declaration closure');
    visited.add(path);
    const absolute = resolve(destination, 'declarations', path);
    const text = readFileSync(absolute, 'utf8');
    if (text.includes(radixIcons) || /\b(?:CominsTableIcon\w*|NeutralIcon\w*|iconData)\b/.test(text)
      || /(?:table-icons|shared\/icon-data)/.test(path)) throw new Error('private icon declaration leak');
    const source = snapshot.getDefaultProjectForFile(absolute)?.program.getSourceFile(absolute);
    if (!source) throw new Error('missing declaration source');
    function follow(literal) {
      if (!literal || ![SyntaxKind.StringLiteral, SyntaxKind.NoSubstitutionTemplateLiteral].includes(literal.kind)) throw new Error('unresolved declaration import');
      if (!literal.text.startsWith('.')) return;
      const base = posix.normalize(posix.join(posix.dirname(path), literal.text));
      const candidates = base.endsWith('.d.ts') ? [base] : /\.[cm]?js$/.test(base)
        ? [base.replace(/\.[cm]?js$/, '.d.ts')] : [`${base}.d.ts`, `${base}/index.d.ts`];
      const match = candidates.find((item) => declarations.includes(item));
      if (!match) throw new Error('unresolved declaration import');
      visit(match);
    }
    function walk(node) {
      if ([SyntaxKind.ImportDeclaration, SyntaxKind.ExportDeclaration].includes(node.kind) && node.moduleSpecifier) follow(node.moduleSpecifier);
      else if (node.kind === SyntaxKind.ImportType) follow(node.argument?.literal);
      node.forEachChild((child) => { walk(child); });
    }
    walk(source);
  }
  try { for (const path of [...publicDeclarations, ...(vueEntry ? ['dist/vue.d.ts'] : [])]) visit(path); }
  finally { snapshot.dispose(); api.close(); }
}

function assertNoBundledThirdPartySources(filename, paths) {
  const manifest = JSON.parse(readPackedFile(filename, 'package.json'));
  const dependencySections = [
    manifest.dependencies,
    manifest.optionalDependencies,
    manifest.peerDependencies,
    manifest.devDependencies,
  ];
  if (
    dependencySections.some(
      (section) => section != null && Object.hasOwn(section, 'lucide-react'),
    )
  ) {
    throw new Error('forbidden dependency declaration');
  }

  const isCominsTable = manifest.name === 'comins-table';
  if (isCominsTable) {
    if (!paths.includes('DESIGN.md')) throw new Error('missing design contract');
    if (
      Object.hasOwn(manifest.dependencies ?? {}, radixIcons)
      || Object.hasOwn(manifest.optionalDependencies ?? {}, radixIcons)
      || Object.hasOwn(manifest.peerDependencies ?? {}, radixIcons)
      || Object.hasOwn(manifest.devDependencies ?? {}, radixIcons)
    ) {
      throw new Error('invalid Radix dependency boundary');
    }
    if (!paths.includes('THIRD_PARTY_NOTICES.md') || !paths.includes('THIRD_PARTY_LICENSES/radix-icons-MIT.txt')) throw new Error('missing copied icon notice/license');
    const packedNotice = readPackedFile(filename, 'THIRD_PARTY_NOTICES.md');
    const repositoryNotice = readFileSync('THIRD_PARTY_NOTICES.md', 'utf8');
    if (packedNotice !== repositoryNotice) throw new Error('Radix notice drift');
    const packedLicense = readPackedFile(filename, 'THIRD_PARTY_LICENSES/radix-icons-MIT.txt');
    if (packedLicense !== readFileSync('THIRD_PARTY_LICENSES/radix-icons-MIT.txt', 'utf8')) throw new Error('copied license drift');
    for (const peer of ['react', 'react-dom']) {
      if (manifest.peerDependenciesMeta?.[peer]?.optional !== true) throw new Error('framework install boundary');
    }
    if (manifest.exports?.['./vue']) {
      const entry = manifest.exports['./vue'];
      if (entry.types !== './dist/vue.d.ts' || entry.import !== './dist/vue.js'
        || manifest.peerDependencies?.vue !== '>=3.5.0 <4' || manifest.peerDependenciesMeta?.vue?.optional !== true) throw new Error('Vue package boundary');
    }
  }

  for (const path of paths.filter((value) => /^dist\/.*\.js$/.test(value))) {
    const source = readPackedFile(filename, path);
    if (/(?:^|\n)\/\/#region node_modules\//.test(source) || /lucide-react/.test(source)) {
      throw new Error('bundled third-party JavaScript');
    }
    if (/(?:from\s*|import\s*)["']@radix-ui\/react-icons["']/.test(source)) {
      throw new Error('Radix runtime import');
    }
  }

  for (const path of paths.filter((value) => /^dist\/.*\.js\.map$/.test(value))) {
    const sourceMap = JSON.parse(readPackedFile(filename, path));
    const sources = Array.isArray(sourceMap.sources) ? sourceMap.sources : [];
    if (
      sources.some((source) =>
        /(^|\/)node_modules\//.test(String(source).replaceAll('\\', '/')),
      )
    ) {
      throw new Error('bundled third-party source map');
    }
  }

  if (isCominsTable) {
    const vueEntry = Boolean(manifest.exports?.['./vue']);
    inspectPublicDeclarations(filename, paths, dirname(filename), vueEntry);
    if (vueEntry) {
      const root = unpackTrustedArtifact(resolve(filename), resolve(dirname(filename), 'framework-graph'));
      for (const [mode, entry] of [['runtime', 'dist/vue.js'], ['declaration', 'dist/vue.d.ts']]) {
        if (!inspectVueGraph({ root, entries: [entry], mode }).ok) throw new Error('Vue transitive framework leak');
      }
    }
  }
}

try {
  const packageJson = JSON.parse(readFileSync('package.json', 'utf8'));
  if (!Array.isArray(packageJson.files) || packageJson.files.length === 0) {
    throw new Error('missing files');
  }
  const roots = packageJson.files.map((entry) => normalize(entry));
  mkdirSync('.local/package-artifacts', { recursive: true });
  const destination = mkdtempSync('.local/package-artifacts/candidate-');
  const packed = JSON.parse(execFileSync(
    'npm',
    ['pack', '--json', '--ignore-scripts', '--pack-destination', destination],
    { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] },
  ));
  if (!Array.isArray(packed) || packed.length !== 1) throw new Error('invalid pack');

  const [{ filename, files }] = packed;
  if (typeof filename !== 'string' || basename(filename) !== filename || !/^[a-z0-9._-]+\.tgz$/i.test(filename)) {
    throw new Error('invalid artifact');
  }
  if (!Array.isArray(files) || files.length === 0) throw new Error('missing artifact files');
  const artifact = `${destination}/${filename}`;
  const paths = files.map((entry) => normalize(entry?.path ?? ''));
  if (!paths.every((path) => covered(path, roots))) throw new Error('unexpected artifact file');
  if (!roots.every((root) => paths.some((path) => path === root || path.startsWith(`${root}/`)))) {
    throw new Error('missing allow-list root');
  }
  assertNoBundledThirdPartySources(artifact, paths);
  execFileSync(process.execPath, [licenseChecker, '--artifact', artifact], {
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  process.stdout.write(`${artifact}\n`);
} catch {
  process.stderr.write(FAILURE);
  process.exitCode = 1;
}
