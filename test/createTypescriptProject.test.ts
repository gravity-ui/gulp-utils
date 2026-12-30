import assert from 'node:assert/strict';
import {mkdtempSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import * as path from 'node:path';
import {pipeline} from 'node:stream/promises';
import {test} from 'node:test';
import type {TestContext} from 'node:test';

import type {Transform} from 'readable-stream';
import Vinyl from 'vinyl';

import {createTypescriptProject} from '../src/index.js';

function createFixture(t: TestContext, sources: Record<string, string>) {
    const projectPath = mkdtempSync(path.join(tmpdir(), 'gulp-utils-project-'));
    t.after(() => rmSync(projectPath, {recursive: true, force: true}));
    writeFileSync(
        path.join(projectPath, 'tsconfig.json'),
        JSON.stringify({
            compilerOptions: {
                target: 'ES2022',
                module: 'ESNext',
                moduleResolution: 'Bundler',
                types: [],
                declaration: false,
            },
        }),
    );
    for (const [name, text] of Object.entries(sources)) {
        writeFileSync(path.join(projectPath, name), text);
    }
    return projectPath;
}

async function compileFiles({
    projectPath,
    sources,
    transform,
}: {
    projectPath: string;
    sources: Record<string, string>;
    transform: Transform;
}) {
    const inputs = Object.entries(sources).map(
        ([name, text]) =>
            new Vinyl({
                cwd: projectPath,
                base: projectPath,
                path: path.join(projectPath, name),
                contents: Buffer.from(text),
            }),
    );
    const output = await pipeline(inputs, transform, async (files: AsyncIterable<unknown>) => {
        const contents = new Map<string, string>();
        for await (const file of files) {
            assert.ok(file instanceof Vinyl && file.isBuffer(), 'Expected a buffered Vinyl output');
            assert.ok(!contents.has(file.relative), `Duplicate output: ${file.relative}`);
            contents.set(file.relative, file.contents.toString('utf8'));
        }
        return contents;
    });
    return {
        names: [...output.keys()].sort(),
        text(name: string) {
            const text = output.get(name);
            assert.ok(text !== undefined, `Missing output: ${name}`);
            return text;
        },
    };
}

test('emits JavaScript and declarations with the public project transformers', async (t) => {
    const sources = {
        'index.ts': `import './style.scss'; export {answer} from './dependency';`,
        'dependency.ts': 'export const answer: number = 42;',
        'styles.d.ts': "declare module '*.scss';",
    };
    const projectPath = createFixture(t, sources);
    const project = await createTypescriptProject({
        projectPath,
        compilerOptions: {declaration: true},
    });
    const transformers = Object.values(project.customTransformers);
    const output = await compileFiles({
        projectPath,
        sources,
        transform: project({
            customTransformers: {before: transformers, afterDeclarations: transformers},
        }),
    });

    assert.deepEqual(output.names, ['dependency.d.ts', 'dependency.js', 'index.d.ts', 'index.js']);
    const reexport = /\bexport\s*\{\s*answer\s*\}\s*from\s*['"]\.\/dependency\.js['"]/;
    assert.match(output.text('index.js'), reexport);
    assert.match(output.text('index.d.ts'), reexport);
    assert.match(output.text('index.js'), /\bimport\s*['"]\.\/style\.css['"]/);
    assert.match(output.text('dependency.js'), /\bexport\s+const\s+answer\s*=\s*42\b/);
    assert.match(
        output.text('dependency.d.ts'),
        /\bexport\s+declare\s+const\s+answer\s*:\s*number\b/,
    );
});

test('reusing a project emits only the current Vinyl inputs', async (t) => {
    const sources = {
        'index.ts': 'export const version: string = "first";',
        'first-only.ts': 'export const removed = true;',
    };
    const projectPath = createFixture(t, sources);
    const project = await createTypescriptProject({projectPath});

    const first = await compileFiles({projectPath, sources, transform: project()});
    assert.deepEqual(first.names, ['first-only.js', 'index.js']);
    assert.match(first.text('index.js'), /\bexport\s+const\s+version\s*=\s*['"]first['"]/);

    const second = await compileFiles({
        projectPath,
        sources: {'index.ts': 'export const version: string = "second";'},
        transform: project(),
    });
    assert.deepEqual(second.names, ['index.js']);
    assert.match(second.text('index.js'), /\bexport\s+const\s+version\s*=\s*['"]second['"]/);
});
