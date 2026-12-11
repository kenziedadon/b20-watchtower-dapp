module.exports = {
  transform: {
    '^.+\\.(t|j)sx?$': ['babel-jest', { configFile: './babel.config.json' }],
  },
  moduleFileExtensions: ['ts', 'tsx', 'js', 'jsx', 'json'],
  testMatch: ['**/src/**/*.test.ts'],
};
