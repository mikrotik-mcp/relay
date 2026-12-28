import { z } from "zod";

const effort = z.enum([
  "none",
  "minimal",
  "low",
  "medium",
  "high",
  "xhigh",
  "max",
  "ultra",
  "persistent",
]);
const speed = z.enum(["standard", "fast", "ultrafast"]);
export const planOptions = z.strictObject({
  effort: effort.optional(),
  speed,
});
export type PlanOptions = z.infer<typeof planOptions>;

const planModel = z.object({
  id: z.string().regex(/^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$/),
  name: z.string().trim().min(1).max(100),
  images: z.literal(false),
  plan: z.object({
    efforts: z.array(effort).max(16),
    defaultEffort: effort.optional(),
    speeds: z.array(speed).min(1).max(3),
  }),
});
export type PlanModel = z.infer<typeof planModel>;
export const planCatalog = z
  .array(planModel)
  .min(1)
  .max(100)
  .refine((rows) => new Set(rows.map((m) => m.id)).size === rows.length);

const listing = z.object({
  model: z.string(),
  displayName: z.string(),
  hidden: z.boolean().optional(),
  isDefault: z.boolean().optional(),
  supportedReasoningEfforts: z.array(z.object({ reasoningEffort: z.string() })),
  defaultReasoningEffort: z.string().nullish(),
  additionalSpeedTiers: z.array(z.string()).nullish(),
  serviceTiers: z.array(z.object({ id: z.string() })).nullish(),
});

// Keep only selectable models and safe CLI values from the account catalog.
export function listedModels(data: unknown[]) {
  const models: PlanModel[] = [];
  for (const raw of data) {
    const m = listing.safeParse(raw).data;
    if (!m || m.hidden) continue;
    const efforts = m.supportedReasoningEfforts.flatMap((e) => {
      const value = effort.safeParse(e.reasoningEffort).data;
      return value ? [value] : [];
    });
    const tiers = new Set([
      ...(m.additionalSpeedTiers ?? []),
      ...(m.serviceTiers ?? []).map((t) => t.id),
    ]);
    const speeds: PlanOptions["speed"][] = ["standard"];
    if (tiers.has("priority") || tiers.has("fast")) speeds.push("fast");
    if (tiers.has("ultrafast")) speeds.push("ultrafast");
    const result = planModel.safeParse({
      id: m.model,
      name: m.displayName || m.model,
      images: false,
      plan: {
        efforts,
        defaultEffort:
          efforts.find((e) => e === m.defaultReasoningEffort) ?? efforts[0],
        speeds,
      },
    });
    if (!result.success || models.some((v) => v.id === m.model)) continue;
    if (m.isDefault) models.unshift(result.data);
    else models.push(result.data);
  }
  return planCatalog.parse(models);
}

export function resolvePlan(models: PlanModel[], id: string, input?: unknown) {
  const spec = models.find((m) => m.id === id)?.plan;
  if (!spec) throw Error("Unknown subscription model");
  const options = planOptions.parse(input ?? { speed: "standard" });
  const reasoning = options.effort ?? spec.defaultEffort;
  if (
    (reasoning && !spec.efforts.includes(reasoning)) ||
    !spec.speeds.includes(options.speed)
  )
    throw Error("Unsupported subscription settings");
  return { effort: reasoning, speed: options.speed };
}
