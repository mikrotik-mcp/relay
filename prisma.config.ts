import "dotenv/config";
import { definePrismaConfig } from "prisma/config";
import { defineConfig } from "@prisma/orm-mongo/config";
export default definePrismaConfig({
  skills: { agents: [] },
  orm: defineConfig({
    contract: "./packages/db/contract.prisma",
    db: { connection: process.env.DATABASE_URL! },
  }),
});
