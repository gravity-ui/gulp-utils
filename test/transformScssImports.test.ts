import assert from 'node:assert/strict';
import {test} from 'node:test';

import * as ts from 'typescript';

import {transformScssImportsFactory} from '../src/transformScssImports.js';

import {getTranspiledBody} from './getTranspiledBody.js';

for (const comment of ['/* KEEP */', '// KEEP']) {
    test(`preserves SCSS require comments and arguments with ${comment}`, () => {
        const {outputText} = ts.transpileModule(
            `require(\n${comment}\n"./style.scss", {extra: true});`,
            {
                compilerOptions: {module: ts.ModuleKind.ESNext},
                transformers: {before: [transformScssImportsFactory(ts)]},
            },
        );

        assert.ok(outputText.includes(comment), outputText);
        assert.match(outputText, /"\.\/style\.css"/);
        assert.match(outputText, /,\s*\{ extra: true \}/);
    });
}

test('transforms nested SCSS requires in additional arguments', () => {
    const {outputText} = ts.transpileModule('require("./outer.scss", require("./inner.scss"));', {
        compilerOptions: {module: ts.ModuleKind.ESNext},
        transformers: {before: [transformScssImportsFactory(ts)]},
    });

    assert.equal(getTranspiledBody(outputText), 'require("./outer.css", require("./inner.css"));');
});
