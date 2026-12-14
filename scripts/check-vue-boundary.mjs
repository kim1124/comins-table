// Trusted local syntax graphs. SFC imports come from the official compiler's script/template output.
import { API } from 'typescript/unstable/sync';
import { SyntaxKind } from 'typescript/unstable/ast';
import { compileScript, compileTemplate, parse } from '@vue/compiler-sfc';
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, isAbsolute, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { vueCompilerFileSystem } from './vue-compiler-fs.mjs';

const repository = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const forbidden = /^(?:react|react-dom|@types\/react|@types\/react-dom)(?:\/|$)/u;
const framework = /^(?:vue|@vue\/[^/]+)(?:\/|$)/u;
const inside = (root, path) => { const name = relative(root, path); return name !== '..' && !name.startsWith(`..${sep}`) && !isAbsolute(name); };

export function inspectVueGraph({ root, entries, mode }) {
  if (!['source', 'runtime', 'declaration'].includes(mode)) throw new Error('Unknown Vue graph mode');
  root = realpathSync(root);
  if (!Array.isArray(entries) || entries.length === 0) throw new Error('Vue graph entries required');
  const temporary = mkdtempSync(resolve(tmpdir(), 'comins-vue-graph-'));
  const api = new API({ cwd: root });
  const violations = new Set();
  const unresolved = new Set();
  const visited = new Set();
  const snapshots = [];
  function visit(file) {
    if (visited.has(file)) return;
    visited.add(file);
    const label = relative(root, file).replaceAll(sep, '/');
    if (!inside(root, file) || !inside(root, realpathSync(file))) { unresolved.add(`${label}: outside graph root`); return; }
    if (/(?:^|\/)react(?:[./-]|$)|^src\/(?:clipboard|selection)\.ts$|\.tsx$/u.test(label)) {
      violations.add(`${label}: Vue -> React adapter`); return;
    }
    let syntaxPath = file;
    if (mode === 'source' && file.endsWith('.vue')) {
      try {
        const { descriptor, errors } = parse(readFileSync(file, 'utf8'), { filename: file });
        if (errors.length) throw new Error('SFC parse failed');
        if ([descriptor.script, descriptor.scriptSetup, descriptor.template, ...descriptor.styles, ...descriptor.customBlocks].some((block) => block?.src)) {
          unresolved.add(`${label}: unsupported external SFC block`); return;
        }
        const script = descriptor.script || descriptor.scriptSetup ? compileScript(descriptor, { id: 'comins-boundary', fs: vueCompilerFileSystem }) : null;
        const template = descriptor.template ? compileTemplate({ source: descriptor.template.content, filename: file, id: 'comins-boundary', compilerOptions: { bindingMetadata: script?.bindings } }) : null;
        if (template?.errors.length) throw new Error('SFC template compile failed');
        syntaxPath = resolve(temporary, `${visited.size}.ts`);
        writeFileSync(syntaxPath, `${script?.content ?? ''}\n${template?.code ?? ''}`);
      } catch { unresolved.add(`${label}: SFC compiler could not inspect all dependencies`); return; }
    }
    const snapshot = api.updateSnapshot({ openFiles: [syntaxPath] });
    snapshots.push(snapshot);
    const project = snapshot.getDefaultProjectForFile(syntaxPath);
    const source = project?.program.getSourceFile(syntaxPath);
    if (!source || project.program.getSyntacticDiagnostics(syntaxPath).length) { unresolved.add(`${label}: syntax unavailable`); return; }
    function follow(literal) {
      if (!literal || ![SyntaxKind.StringLiteral, SyntaxKind.NoSubstitutionTemplateLiteral].includes(literal.kind)) { unresolved.add(`${label}: computed module path`); return; }
      const specifier = literal.text;
      const edge = `${label} -> ${specifier}`;
      if (forbidden.test(specifier)) { violations.add(edge); return; }
      if (framework.test(specifier)) return;
      let target;
      if (syntaxPath === file && mode !== 'runtime') {
        const symbol = project.checker.getSymbolAtLocation(literal);
        target = symbol?.declarations.find((declaration) => declaration.kind === SyntaxKind.SourceFile)?.resolve()?.fileName;
      }
      if (!target && specifier.startsWith('.')) {
        const base = resolve(dirname(file), specifier);
        const candidates = mode === 'runtime' ? [base] : [base, `${base}.ts`, `${base}.d.ts`, `${base}.tsx`, resolve(base, 'index.ts')];
        target = candidates.find((candidate) => existsSync(candidate) && lstatSync(candidate).isFile());
      }
      // A normally installed package root itself lives under node_modules.
      // Reject dependency directories beneath that root, not its installation ancestors.
      if (!target || !inside(root, target) || relative(root, target).split(sep).includes('node_modules')) { unresolved.add(`${edge}: unresolved internal dependency`); return; }
      visit(target);
    }
    for (const reference of [...source.referencedFiles, ...source.typeReferenceDirectives, ...source.libReferenceDirectives]) unresolved.add(`${label}: uninspected triple-slash ${reference.fileName}`);
    function walk(node) {
      if ([SyntaxKind.ImportDeclaration, SyntaxKind.ExportDeclaration].includes(node.kind) && node.moduleSpecifier) follow(node.moduleSpecifier);
      else if (node.kind === SyntaxKind.ImportType) follow(node.argument?.literal);
      else if (node.kind === SyntaxKind.ExternalModuleReference) follow(node.expression);
      else if (node.kind === SyntaxKind.CallExpression && (node.expression.kind === SyntaxKind.ImportKeyword
        || (node.expression.kind === SyntaxKind.Identifier && node.expression.text === 'require'))) follow(node.arguments[0]);
      node.forEachChild((child) => { walk(child); });
    }
    walk(source);
  }
  try {
    for (const entry of entries) {
      const target = resolve(root, entry);
      if (isAbsolute(entry) || !inside(root, target) || !lstatSync(target).isFile()) throw new Error('Invalid Vue graph entry');
      visit(target);
    }
    return { ok: !violations.size && !unresolved.size, violations: [...violations].sort(), unresolved: [...unresolved].sort() };
  } finally { for (const snapshot of snapshots) snapshot.dispose(); api.close(); rmSync(temporary, { recursive: true, force: true }); }
}

function main() {
  try {
    const results = {
      source: inspectVueGraph({ root: repository, entries: ['src/vue.ts'], mode: 'source' }),
      runtime: inspectVueGraph({ root: repository, entries: ['dist/vue.js'], mode: 'runtime' }),
      declaration: inspectVueGraph({ root: repository, entries: ['dist/vue.d.ts'], mode: 'declaration' }),
    };
    process.stdout.write(`${JSON.stringify(results, null, 2)}\n`);
    process.exitCode = Object.values(results).every((value) => value.ok) ? 0 : 1;
  } catch { process.stderr.write('vue-boundary-check: setup failed\n'); process.exitCode = 2; }
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
