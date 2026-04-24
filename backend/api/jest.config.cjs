/** @type {import("jest").Config} */
// Coverage excludes: Nest *Module wiring, bootstrap, Prisma/Redis glue, SSE proxy (needs undici/http
// mocking that breaks other suites), JwtTokenService (jwt branch noise; still covered by AuthService specs).
module.exports = {
  testEnvironment: "node",
  roots: ["<rootDir>/src"],
  testMatch: ["**/*.spec.ts"],
  moduleFileExtensions: ["js", "json", "ts"],
  transform: {
    "^.+\\.ts$": [
      "ts-jest",
      {
        tsconfig: "<rootDir>/tsconfig.json",
      },
    ],
  },
  moduleNameMapper: {
    "^@generated/prisma$": "<rootDir>/src/generated/prisma/client",
  },
  collectCoverageFrom: [
    "src/**/*.ts",
    "!src/**/*.spec.ts",
    "!src/**/*Module.ts",
    "!src/main.ts",
    "!src/types/**",
    "!src/generated/**",
    "!src/**/*.dto.ts",
    "!src/test/**",
    "!src/common/libs/prisma/PrismaService.ts",
    "!src/auth/CurrentUser.ts",
    "!src/auth/JwtTokenService.ts",
    "!src/chat/ChatSseProxyService.ts",
  ],
  coverageDirectory: "coverage",
  coverageThreshold: {
    global: {
      branches: 80,
      functions: 80,
      lines: 80,
      statements: 80,
    },
  },
};
