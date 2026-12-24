import js from '@eslint/js';
import reactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  { ignores: ['.prism/', '.wrangler/', 'out/'] },
  js.configs.recommended,
  tseslint.configs.recommended,
  // Control characters are what these expressions look for
  { files: ['**/toml-*.ts'], rules: { 'no-control-regex': 'off' } },
  { languageOptions: { globals: { ...globals.browser, ...globals.node } } },
  { files: ['engine/**/*.tsx', 'engine/site/**/*.ts'], plugins: { 'react-hooks': reactHooks }, rules: { 'react-hooks/rules-of-hooks': 'error', 'react-hooks/exhaustive-deps': 'warn' } },
);
