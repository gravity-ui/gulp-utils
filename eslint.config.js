import baseConfig from '@gravity-ui/eslint-config';
import importOrderConfig from '@gravity-ui/eslint-config/import-order';
import prettierConfig from '@gravity-ui/eslint-config/prettier';
import serverConfig from '@gravity-ui/eslint-config/server';
import {defineConfig, globalIgnores} from 'eslint/config';

export default defineConfig(
    [baseConfig, serverConfig, importOrderConfig, prettierConfig],
    {
        rules: {
            'import/consistent-type-specifier-style': ['error', 'prefer-top-level'],
        },
    },
    {
        files: ['**/*.ts', '**/*.tsx'],
        rules: {
            '@typescript-eslint/prefer-ts-expect-error': 'error',
            '@typescript-eslint/consistent-type-imports': [
                'error',
                {prefer: 'type-imports', fixStyle: 'separate-type-imports'},
            ],
        },
    },
    globalIgnores(['dist']),
);
