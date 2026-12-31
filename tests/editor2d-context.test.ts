import { readdirSync, readFileSync } from 'node:fs';
import ts from 'typescript';
import { expect, it } from 'vitest';

// The 2D editor's modules (src/lib/utils/editor2d/) reach the component's state through one object,
// `ed`, built in FloorPlanCanvas.svelte and typed by Editor2D. The type checker cannot tell a
// property with a setter from one without, and it cannot tell that `get camX()` returns `camY`.
// A slip of either kind would only show when that one code path runs, so it is checked here.

const parse = (name: string, text: string) => ts.createSourceFile(name, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
const component = readFileSync('src/lib/components/editor/FloorPlanCanvas.svelte', 'utf8').replace(/\r\n/g, '\n');
const script = parse('FloorPlanCanvas.ts', /<script lang="ts">\n([\s\S]*?)\n<\/script>/.exec(component)![1]);
const context = parse('context.ts', readFileSync('src/lib/utils/editor2d/context.ts', 'utf8'));

/** Members of Editor2D: whether modules may assign them, and whether they are functions. */
function declared() {
  const members = new Map<string, { readonly: boolean; method: boolean }>();
  for (const statement of context.statements) {
    if (!ts.isInterfaceDeclaration(statement) || statement.name.text !== 'Editor2D') continue;
    for (const member of statement.members) {
      const readonly = ts.isPropertySignature(member) && !!member.modifiers?.some(modifier => modifier.kind === ts.SyntaxKind.ReadonlyKeyword);
      members.set(member.name!.getText(context), { readonly, method: ts.isMethodSignature(member) });
    }
  }
  return members;
}

/** Properties of the `ed` object in the component: the text of each getter and setter body, and the plain ones. */
function built() {
  const properties = new Map<string, { get?: string; set?: string; value?: string }>();
  const visit = (node: ts.Node) => {
    if (ts.isVariableDeclaration(node) && node.name.getText(script) === 'ed' && node.initializer && ts.isObjectLiteralExpression(node.initializer)) {
      for (const property of node.initializer.properties) {
        const name = property.name!.getText(script);
        const entry = properties.get(name) ?? {};
        const body = (accessor: ts.AccessorDeclaration) => accessor.body!.statements.map(statement => statement.getText(script)).join(' ');
        if (ts.isGetAccessorDeclaration(property)) entry.get = body(property);
        else if (ts.isSetAccessorDeclaration(property)) entry.set = `${property.parameters[0].name.getText(script)} => ${body(property)}`;
        else entry.value = ts.isShorthandPropertyAssignment(property) ? name : (property as ts.PropertyAssignment).initializer.getText(script);
        properties.set(name, entry);
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(script);
  return properties;
}

/** The stores whose current value the context passes on (`$name` in the component). */
const stores = new Set(['viewOnly', 'panMode', 't']);

it('builds the context with exactly the members Editor2D declares', () => {
  expect(declared().size).toBeGreaterThan(20);
  expect([...built().keys()].sort()).toEqual([...declared().keys()].sort());
});

it('reads and writes the variable of the same name, and nothing else', () => {
  const wrong: string[] = [];
  const members = declared();
  for (const [name, property] of built()) {
    const member = members.get(name);
    if (!member) continue;
    if (member.method) {
      if (property.value !== name) wrong.push(`${name} should be the component's function ${name}`);
      continue;
    }
    if (property.get !== `return ${stores.has(name) ? '$' : ''}${name};`) wrong.push(`get ${name}: ${property.get}`);
    if (member.readonly && property.set) wrong.push(`${name} is readonly in Editor2D but has a setter`);
    if (!member.readonly && property.set !== `v => ${name} = v;`) wrong.push(`set ${name}: ${property.set ?? 'missing, although Editor2D lets modules assign it'}`);
  }
  expect(wrong).toEqual([]);
});

it('is the only way the modules reach the component: each one names its context `ed` and declares what it uses', () => {
  const members = declared();
  const unknown: string[] = [];
  const used = new Set<string>();
  for (const file of readdirSync('src/lib/utils/editor2d').filter(name => name.endsWith('.ts') && name !== 'context.ts')) {
    const source = parse(file, readFileSync(`src/lib/utils/editor2d/${file}`, 'utf8'));
    const visit = (node: ts.Node) => {
      if (ts.isPropertyAccessExpression(node) && ts.isIdentifier(node.expression) && node.expression.text === 'ed') {
        used.add(node.name.text);
        if (!members.has(node.name.text)) unknown.push(`${file}: ed.${node.name.text}`);
      }
      ts.forEachChild(node, visit);
    };
    visit(source);
  }
  expect(unknown).toEqual([]);
  // A member no module uses any more goes, with its accessor: the context is what the modules need, not a second copy of the component.
  expect([...members.keys()].filter(name => !used.has(name))).toEqual([]);
});
