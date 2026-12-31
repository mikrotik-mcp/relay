import { modelRuntime } from "./local-providers";
import { planOptions, type PlanModel } from "./plan-models";
import { reads } from "./catalog";
export { reads, policy } from "./catalog";
import { z } from "zod";
export const id = z.string().regex(/^[a-zA-Z0-9_-]{1,80}$/);
export const alias = z
  .string()
  .regex(/^[a-zA-Z0-9_.-]+(?: [a-zA-Z0-9_.-]+)*$/)
  .max(63);
export const identityName = z.string().regex(/^[a-zA-Z0-9_.-]{1,63}$/);
export const label = z.string().trim().min(1).max(100);
export const modelSpec = z.strictObject({
  id: label,
  name: z.string().trim().max(100).default(""),
  context: z.number().int().positive().max(10000000).optional(),
  output: z.number().int().positive().max(10000000).optional(),
  effort: z
    .enum(["off", "none", "minimal", "low", "medium", "high", "xhigh", "max"])
    .optional(),
  images: z.boolean(),
});
export type ModelSpec = z.infer<typeof modelSpec>;
const envName = z.string().regex(/^[A-Za-z_][A-Za-z0-9_]{0,79}$/);
export const launchSpec = z.strictObject({
  command: z.string().trim().min(1).max(512),
  args: z.array(z.string().max(2048)).max(64).default([]),
  cwd: z.string().trim().max(512).default(""),
  variables: z.array(envName).max(32).default([]),
  passthrough: z.array(envName).max(32).default([]),
});
export const profile = z.strictObject({
  name: label,
  launch: launchSpec.optional(),
  runtime: modelRuntime.optional(),
  brand: z
    .string()
    .regex(/^[a-z-]{1,32}$/)
    .optional(),
  providerId: z
    .string()
    .regex(/^[a-z0-9_-]{1,80}$/)
    .optional(),
  models: z
    .array(modelSpec)
    .max(100)
    .refine((rows) => new Set(rows.map((r) => r.id)).size === rows.length)
    .optional(),
  headers: z
    .record(
      z
        .string()
        .regex(
          /^(?:authorization|x-(?!forwarded|real-ip|original|rewrite|http-method|relay)[a-z0-9-]{1,64})$/i,
        ),
      z.string().regex(/^[ -~]{1,2048}$/),
    )
    .refine((v) => Object.keys(v).length <= 12)
    .optional(),
  adapter: z.enum(["openai", "responses", "anthropic", "google", "mcp"]),
  url: z.url().max(512),
  model: z.string().max(100),
  clientId: z.string().trim().max(200).default(""),
  issuer: z.string().trim().max(512).default(""),
  oauthScope: z.string().trim().max(512).default(""),
  secret: z.string().max(4096).default(""),
  tools: z.boolean(),
  vision: z.boolean().default(false),
  devices: z.array(alias).max(64).default([]),
  timeoutMs: z.number().int().min(1000).max(60000).default(30000),
  contextTokens: z.number().int().min(1).max(10000000).nullable().default(null),
  inputPrice: z.number().int().min(0).max(100000000).nullable().default(null),
  outputPrice: z.number().int().min(0).max(100000000).nullable().default(null),
});
export type Profile = Omit<z.infer<typeof profile>, "models"> & {
  sotoon?: boolean;
  isolation?: { alias: string; physical: string }[];
  models?: (ModelSpec & { plan?: PlanModel["plan"] })[];
  key: string;
  revision: string;
};
export const noteDraft = z.strictObject({
  content: z.string().trim().min(1).max(8000),
  kind: z.enum(["fact", "lesson", "constraint", "preference", "procedure"]),
});
export type NoteDraft = z.infer<typeof noteDraft>;
export const mention = z.strictObject({
  mcp: id,
  revision: id,
  devices: z.array(alias).min(1).max(8),
  tools: z.array(z.enum(reads)).max(8),
});
export type Mention = z.infer<typeof mention>;
export const turn = z.strictObject({
  monitorRevision: id.optional(),
  key: id,
  input: z.string().trim().min(1).max(8000),
  parent: id.or(z.literal("")).default(""),
  replyTo: z.strictObject({ key: id, role: z.enum(["user", "assistant"]) }).optional(),
  provider: id,
  model: label.optional(),
  plan: planOptions.optional(),
  mcp: id.or(z.literal("")).default(""),
  devices: z.array(alias).max(8).default([]),
  skill: id.optional(),
  mentions: z.array(mention).min(1).max(8).optional(),
  change: z.boolean().default(false),
  files: z.array(id).max(3).default([]),
  voiceSession: z.uuid().optional(),
  voice: z.boolean().default(false),
});
export type Turn = z.infer<typeof turn>;
export const guidance =
  "Answer in the user's language. For ordinary questions, avoid router access. For live facts, select only authorized devices and obtain current evidence. Clarify ambiguous targets. Explain the effect and risk of a proposed change, wait for the application's approval event and verify the result independently. Report each device separately. Distinguish proposed, pending, applied, verified, failed and unknown outcomes. Never claim that a timeout proves failure or that a plan was executed.";
export const rename = z.strictObject({ device: alias, name: identityName });
export const read = z.strictObject({ device: alias, operation: z.enum(reads) });
