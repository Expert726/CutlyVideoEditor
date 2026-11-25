// Architecture boundaries (docs/ARCHITECTURE.md). Allowed direction: app → features → shared → core.
// A feature never imports another feature; core never imports anything above it.
const fs = require('fs');
const path = require('path');

const FEATURES = fs.readdirSync(path.join(__dirname, 'src/features')).filter((f) => fs.statSync(path.join(__dirname, 'src/features', f)).isDirectory());
const ABOVE = (groups, message) => ({ 'no-restricted-imports': ['error', { patterns: [{ group: groups, message }] }] });

module.exports = {
  root: true,
  extends: '@react-native',
  overrides: [
    {
      files: ['src/core/**'],
      rules: ABOVE(['@app', '@app/*', '@shared', '@shared/*', '@features', '@features/*', '**/app/**', '**/shared/**', '**/features/**'],
        'core is the bottom layer: it must not import app, shared or features.'),
    },
    {
      files: ['src/shared/**'],
      rules: ABOVE(['@app', '@app/*', '@features', '@features/*', '**/app/**', '**/features/**'],
        'shared must not import app or features (move the code down to shared/core, or up into the feature).'),
    },
    // Each feature: no other feature / app, and relative imports may not climb out of the feature folder.
    ...FEATURES.flatMap((name) => {
      const others = {
        group: ['@app', '@app/*', '**/app/**', '@features/*', `!@features/${name}`, `!@features/${name}/**`, '**/features/**'],
        message: `features/${name} must not import other features or app. Share code through src/shared or src/core, and navigate by route name.`,
      };
      const escape = (up) => ({ group: [`${up}*`], message: `Relative import leaves features/${name}: use @shared/... or @core/... instead.` });
      return ['', '../', '../../'].map((extra, depth) => ({
        files: [`src/features/${name}/${'*/'.repeat(depth)}*.{ts,tsx}`],
        rules: { 'no-restricted-imports': ['error', { patterns: [others, escape(`../${extra}`)] }] },
      }));
    }),
    {
      files: ['src/app/**'],
      rules: ABOVE(['@features/*/*'], 'app uses a feature only through its public index (@features/<name>).'),
    },
  ],
};
