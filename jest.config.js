// Pruebas unitarias con Jest (misma base que 10490_LATAM_ui-interconnect-frontend_IIT).
// `npm test` corre en Node (jsdom), sin navegador, y genera lo que pide Sonar:
//   coverage/lcov.info (cobertura) y test-report.xml (jest-sonar-reporter).
module.exports = {
  preset: 'jest-preset-angular',
  setupFilesAfterEnv: ['<rootDir>/setup-jest.ts'],
  testResultsProcessor: 'jest-sonar-reporter',
  collectCoverage: true,
  coverageReporters: ['lcov', 'text-summary'],
  collectCoverageFrom: ['src/app/**/*.ts', '!src/app/**/*.spec.ts', '!src/main.ts'],
  // Alias de tsconfig.json
  moduleNameMapper: {
    '^@core/(.*)$': '<rootDir>/src/app/core/$1',
    '^@layout/(.*)$': '<rootDir>/src/app/layout/$1',
    '^@shared/(.*)$': '<rootDir>/src/app/shared/$1',
    '^@features/(.*)$': '<rootDir>/src/app/features/$1',
    '^@env/(.*)$': '<rootDir>/src/environments/$1',
  },
  // Angular y rxjs publican ESM (.mjs): Jest debe transformarlos.
  transformIgnorePatterns: ['<rootDir>/node_modules/(?!.*\\.mjs$)'],
  testPathIgnorePatterns: ['<rootDir>/node_modules/', '<rootDir>/dist/', '<rootDir>/src/environments/'],
  // Como Jasmine: los spies (jest.spyOn) se restauran después de cada prueba.
  restoreMocks: true,
  testTimeout: 30000,
};
