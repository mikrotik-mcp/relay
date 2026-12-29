import "dotenv/config";
import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "tests/browser",
  workers: 1,
  use: { baseURL: process.env.ORIGIN ?? "http://localhost:4391" },
  timeout: process.env.CI ? 60000 : 20000,
});
