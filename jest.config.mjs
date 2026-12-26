import nextJest from "next/jest.js";

const createJestConfig = nextJest({
  dir: "./",
});

const sharedConfig = {
  clearMocks: true,
  moduleNameMapper: {
    "^@/(.*)$": "<rootDir>/src/$1",
  },
  testPathIgnorePatterns: ["/node_modules/", "/.next/"],
};

const nodeProject = createJestConfig({
  ...sharedConfig,
  displayName: "node",
  setupFilesAfterEnv: ["<rootDir>/jest.setup.ts"],
  testEnvironment: "node",
  testMatch: ["<rootDir>/src/**/*.test.ts"],
});

const uiProject = createJestConfig({
  ...sharedConfig,
  displayName: "ui",
  setupFilesAfterEnv: ["<rootDir>/jest.setup.ui.ts"],
  testEnvironment: "jsdom",
  testMatch: ["<rootDir>/src/**/*.test.tsx"],
});

export default async function jestConfig() {
  return {
    projects: [await nodeProject(), await uiProject()],
  };
}
