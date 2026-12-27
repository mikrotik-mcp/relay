import "temporal-polyfill/global";
import mongo from "@prisma/orm-mongo/runtime";
import { contractFromJson } from "@prisma/orm-mongo/static";
import type { Contract } from "./contract.d.ts";
import json from "./contract.json" with { type: "json" };
import { MongoClient } from "mongodb";

export const client = new MongoClient(process.env.DATABASE_URL!, {
  serverSelectionTimeoutMS: 5000,
});
export const db = client.db();
export const prisma = mongo({
  contract: contractFromJson<Contract>(json),
  mongoClient: client,
  dbName: db.databaseName,
});
export const entries = db.collection("entries"),
  turns = db.collection("turns"),
  events = db.collection("events"),
  accounts = db.collection("accounts"),
  schedules = db.collection("schedules");
export const uid = () => crypto.randomUUID();
export function entry(scope: string, kind: string, key: string, data: object) {
  return { scope, kind, key, data, created: new Date() };
}
export const get = (scope: string, kind: string, key: string) =>
  entries.findOne({ scope, kind, key });
export const list = (scope: string, kind: string) =>
  entries.find({ scope, kind }).sort({ created: -1 }).limit(150).toArray();
export const save = (scope: string, kind: string, key: string, data: object) =>
  entries.updateOne(
    { scope, kind, key },
    { $set: { data }, $setOnInsert: { created: new Date() } },
    { upsert: true },
  );
