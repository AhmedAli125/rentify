const js = require('@eslint/js');
const tseslint = require('typescript-eslint');

// Physical-direction style properties. Use start/end (marginStart, paddingEnd, start, end,
// borderStartWidth, ...) so layouts flip for Urdu. Matches left, right, marginLeft,
// paddingRight, borderTopLeftRadius, borderLeftColor, ...
const PHYSICAL = '^(left|right|(margin|padding|border)(Left|Right)|border(Top|Bottom)(Left|Right)Radius|border(Left|Right)(Width|Color))$';

const noPhysicalDirection = [
  {
    selector: `Property[key.name=/${PHYSICAL}/]`,
    message: 'Use logical start/end (marginStart, paddingEnd, start, end...), never left/right. See CLAUDE.md.',
  },
  {
    selector: `Property[key.value=/${PHYSICAL}/]`,
    message: 'Use logical start/end (marginStart, paddingEnd, start, end...), never left/right. See CLAUDE.md.',
  },
  {
    selector: "Literal[value=/^(left|right)$/]",
    message: "No hardcoded 'left'/'right' (textAlign, alignment...). Use 'start'/'end'. See CLAUDE.md.",
  },
];

const noAmbientTime = [
  {
    selector: "NewExpression[callee.name='Date'][arguments.length=0]",
    message: 'No ambient time. Take a Clock (src/platform/clock) or a date argument.',
  },
  {
    selector: "MemberExpression[object.name='Date'][property.name='now']",
    message: 'No ambient time. Take a Clock (src/platform/clock) or a date argument.',
  },
];

const noLiteralStrings = [
  {
    selector: "JSXElement > JSXText[value=/\\S/]",
    message: 'No literal strings in components. Externalise to src/i18n/locales and use translate().',
  },
  {
    selector: "JSXElement > JSXExpressionContainer > Literal[value=/\\S/]",
    message: 'No literal strings in components. Externalise to src/i18n/locales and use translate().',
  },
];

module.exports = tseslint.config(
  { ignores: ['node_modules/', 'android/', 'ios/', '.claude/', 'dist/', '.expo/'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['src/**/*.{ts,tsx}', 'App.tsx'],
    rules: {
      'no-restricted-syntax': ['error', ...noPhysicalDirection, ...noAmbientTime, ...noLiteralStrings],
    },
  },
  {
    // The Clock adapter is the one place allowed to read the ambient time.
    files: ['src/platform/clock/systemClock.ts'],
    rules: { 'no-restricted-syntax': ['error', ...noPhysicalDirection, ...noLiteralStrings] },
  },
  {
    // Tests build fixed instants and feed fixtures; neither ambient time nor UI strings apply.
    files: ['**/*.test.{ts,tsx}'],
    rules: { 'no-restricted-syntax': ['error', ...noPhysicalDirection, ...noAmbientTime] },
  },
  { files: ['*.config.js'], languageOptions: { globals: { module: 'readonly', require: 'readonly' } }, rules: { '@typescript-eslint/no-require-imports': 'off' } },
);
