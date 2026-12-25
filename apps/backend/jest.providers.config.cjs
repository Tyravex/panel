const { testRegex, ...base } = require('./package.json').jest;
module.exports = {
  ...base,
  rootDir: './src',
  testPathIgnorePatterns: ['/node_modules/'],
  testMatch: [
    '<rootDir>/modules/services/databases/test/database-providers.integration.spec.ts',
    '<rootDir>/modules/services/databases/test/database-workspace-providers.integration.spec.ts',
  ],
};
