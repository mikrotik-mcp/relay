import { z } from "zod";
import { reads, label } from "./contracts";

function skill(
  id: string,
  group: string,
  name: string,
  fa: string,
  instruction: string,
  descriptionFa: string,
  ...tools: (typeof reads)[number][]
) {
  return { id, group, name, fa, instruction, descriptionFa, tools, version: 1 };
}

// Built-in procedures and personal skills share the same read-only tool catalog.
export const skills = [
  skill(
    "vitals",
    "system",
    "Router vitals",
    "سلامت روتر",
    "Summarize CPU, used RAM and uptime per router. Show the formula for memory use and flag missing readings.",
    "مصرف پردازنده، محاسبهٔ حافظهٔ مصرفی و زمان روشن بودن هر روتر را گزارش کن.",
    "get_system_resources",
  ),
  skill(
    "sensors",
    "system",
    "Hardware sensors",
    "حسگرهای سخت‌افزار",
    "Report sensor values and units. Separate unavailable sensors from reported faults. Avoid assuming thermal limits.",
    "دما، ولتاژ و وضعیت حسگرها را با واحد نشان بده و خطا را از دادهٔ ناموجود تفکیک کن.",
    "get_system_health",
  ),
  skill(
    "inventory",
    "system",
    "Router inventory",
    "شناسنامهٔ روترها",
    "Match each selected alias to its identity, board, architecture and RouterOS version. Highlight inconsistent versions.",
    "نام، برد، معماری و نسخهٔ RouterOS هر روتر و اختلاف نسخه‌ها را مشخص کن.",
    "get_system_identity",
    "get_system_resources",
  ),
  skill(
    "features",
    "system",
    "Device capabilities",
    "قابلیت‌های دستگاه",
    "Group reported capabilities by feature family. Mark the requested features as supported, unsupported or unknown.",
    "قابلیت‌های اعلام‌شده را دسته‌بندی کن و پشتیبانی از ویژگی موردنظر را بررسی کن.",
    "get_device_capabilities",
  ),
  skill(
    "headroom",
    "system",
    "Capacity planning",
    "ظرفیت آزاد",
    "Calculate available memory and storage percentages. Rank resource bottlenecks and distinguish snapshots from trends.",
    "درصد حافظه و فضای ذخیره‌سازی آزاد و گلوگاه‌ها را بدون فرض روند تاریخی مشخص کن.",
    "get_system_resources",
  ),
  skill(
    "load",
    "system",
    "Load and temperature",
    "بار و دما",
    "Compare current CPU load with temperature and fan readings. Identify missing correlations without inferring causality.",
    "بار فعلی پردازنده را کنار دما و دور فن بررسی کن و علت قطعی فرض نکن.",
    "get_system_resources",
    "get_system_health",
  ),
  skill(
    "ports",
    "links",
    "Port status",
    "وضعیت پورت‌ها",
    "Group interfaces by type and distinguish disabled, running and enabled but down ports. List names needing review.",
    "رابط‌ها را بر اساس نوع و وضعیت تفکیک و پورت‌های فعال ولی قطع را مشخص کن.",
    "list_interfaces",
  ),
  skill(
    "traffic",
    "links",
    "Traffic leaders",
    "پرترافیک‌ترین رابط‌ها",
    "Rank interfaces independently by RX and TX rate. Include original rates and units, never treat counters as rates.",
    "رابط‌ها را به تفکیک نرخ دریافت و ارسال با واحد مرتب کن.",
    "monitor_interface_traffic",
  ),
  skill(
    "errors",
    "links",
    "Packet errors",
    "خطاهای بسته‌ها",
    "Rank ports by RX/TX errors and drops. Treat counters as cumulative and propose a second sample interval.",
    "پورت‌ها را بر اساس خطا و افت بسته مرتب کن و برای شمارنده‌های تجمعی نمونه‌گیری بعدی پیشنهاد بده.",
    "get_interface_stats",
  ),
  skill(
    "mtu",
    "links",
    "MTU consistency",
    "سازگاری MTU",
    "Compare reported actual and configured MTU by interface type. Flag mismatches and separate L2 MTU from IP MTU.",
    "MTU عملی و تنظیم‌شده را به تفکیک نوع رابط و لایه مقایسه کن.",
    "list_interfaces",
  ),
  skill(
    "balance",
    "links",
    "Traffic imbalance",
    "عدم توازن ترافیک",
    "Match live rates to active interfaces. Show directional imbalance and handle zero rates explicitly without division by zero.",
    "نرخ زندهٔ رابط‌های فعال و اختلاف دو جهت را با لحاظ مقادیر صفر بررسی کن.",
    "list_interfaces",
    "monitor_interface_traffic",
  ),
  skill(
    "leases",
    "links",
    "DHCP leases",
    "اجاره‌های DHCP",
    "Count leases by server and state. Highlight conflicts and near expiry where available. Omit client identifiers.",
    "اجاره‌ها را بر اساس سرور و وضعیت بشمار و تعارض یا انقضای نزدیک را بدون شناسهٔ کلاینت نشان بده.",
    "list_dhcp_leases",
  ),
  skill(
    "ipv4",
    "routes",
    "IPv4 gateways",
    "دروازه‌های IPv4",
    "List IPv4 default routes, tables, next hops, distances and active flags. Separate backups from equal-cost paths.",
    "مسیرهای پیش‌فرض IPv4 را با جدول، گام بعد، فاصله و وضعیت فعال یا پشتیبان گزارش کن.",
    "list_routes",
  ),
  skill(
    "ipv6",
    "routes",
    "IPv6 readiness",
    "آمادگی IPv6",
    "Check for active ::/0 per routing table and summarize other prefix lengths. Do not equate routes with connectivity.",
    "وجود مسیر فعال ::/0 در هر جدول و طول پیشوندها را بدون فرض دسترسی اینترنت بررسی کن.",
    "list_ipv6_routes",
  ),
  skill(
    "dual",
    "routes",
    "Dual-stack audit",
    "مقایسهٔ IPv4 و IPv6",
    "Compare active IPv4 and IPv6 routes and default-route coverage per table. Identify single-stack gaps.",
    "تعداد مسیرهای فعال و پوشش مسیر پیش‌فرض دو خانواده را به تفکیک جدول مقایسه کن.",
    "list_routes",
    "list_ipv6_routes",
  ),
  skill(
    "failover",
    "routes",
    "WAN failover",
    "پشتیبان WAN",
    "Cross-check IPv4 default routes with reported interface states. Explain priority and uncertainties without triggering failover.",
    "اولویت مسیرهای پیش‌فرض را با وضعیت رابط‌ها تطبیق بده و هیچ جابه‌جایی انجام نده.",
    "list_routes",
    "list_interfaces",
  ),
  skill(
    "inactive",
    "routes",
    "Inactive routes",
    "مسیرهای غیرفعال",
    "Group inactive IPv4 routes by table and gateway. Distinguish disabled entries and potential standby paths.",
    "مسیرهای غیرفعال IPv4 را به تفکیک جدول و دروازه بررسی و موارد خاموش را جدا کن.",
    "list_routes",
  ),
  skill(
    "wg",
    "vpn",
    "WireGuard health",
    "سلامت WireGuard",
    "Group peers by interface, summarize handshake age and transfer counters. Separate never seen from idle. Omit keys.",
    "آخرین تبادل و حجم انتقال همتاها را به تفکیک رابط و بدون کلید گزارش کن.",
    "list_wireguard_peers",
  ),
  skill(
    "ipsec",
    "vpn",
    "IPsec sessions",
    "نشست‌های IPsec",
    "Count active peers by state and summarize uptime. Explain what cannot be inferred about inactive tunnels.",
    "همتاهای فعال و زمان اتصال IPsec را به تفکیک وضعیت بررسی کن.",
    "get_ipsec_active_peers",
  ),
  skill(
    "ppp",
    "vpn",
    "PPP activity",
    "فعالیت PPP",
    "Count active sessions by service and report uptime ranges without usernames, addresses or caller IDs.",
    "تعداد نشست‌های فعال و بازهٔ زمان اتصال را بدون مشخصات کاربران برای هر سرویس گزارش کن.",
    "get_ppp_active",
  ),
  skill(
    "vpn",
    "vpn",
    "VPN overview",
    "نمای کلی VPN",
    "Compare WireGuard handshake evidence with active IPsec peer counts. Keep configured peers separate from live sessions.",
    "شواهد اتصال WireGuard و همتاهای فعال IPsec را با تفکیک پیکربندی از نشست زنده مقایسه کن.",
    "list_wireguard_peers",
    "get_ipsec_active_peers",
  ),
  skill(
    "drift",
    "config",
    "Configuration drift",
    "تغییرات پیکربندی",
    "Summarize reported drift by section and baseline. Distinguish no baseline from unchanged configuration. Omit raw secrets.",
    "اختلاف پیکربندی را با ذکر مبنا و تفکیک فقدان نسخهٔ پایه از نبود تغییر گزارش کن.",
    "config_check_drift",
  ),
  skill(
    "snapshots",
    "config",
    "Snapshot history",
    "تاریخچهٔ نسخه‌ها",
    "Sort snapshots by reported timestamp. Summarize coverage, gaps and newest restore point without restoring anything.",
    "ترتیب زمانی، فاصله‌ها و جدیدترین نقطهٔ بازیابی را بدون اعمال تغییر مشخص کن.",
    "list_config_snapshots",
  ),
  skill(
    "safe-mode",
    "config",
    "Safe Mode review",
    "بررسی Safe Mode",
    "Explain current Safe Mode status and rollback implications. Distinguish unknown session ownership from an inactive mode.",
    "وضعیت Safe Mode و پیامد بازگشت تغییرات را با تفکیک مالک نامشخص از حالت غیرفعال توضیح بده.",
    "safe_mode_status",
  ),
];
export type Skill = (typeof skills)[number];

export const customSkill = z.strictObject({
  name: label,
  instruction: z.string().trim().min(1).max(4000),
  tools: z
    .array(z.enum(reads))
    .min(1)
    .max(8)
    .refine((tools) => new Set(tools).size === tools.length),
});
const customRecord = z.strictObject({
  definition: customSkill,
  history: z.array(customSkill).max(5).optional(),
  version: z.number().int().positive(),
  enabled: z.boolean(),
});

/** Resolve a personal definition from the authenticated account, never the chat payload. */
export function resolveSkill(id: string, data: unknown): Skill | undefined {
  if (!id.startsWith("custom-")) return skills.find((skill) => skill.id === id);
  const record = customRecord.safeParse(data);
  if (!record.success) return;
  const { definition, version } = record.data;
  return {
    id,
    group: "custom",
    ...definition,
    fa: definition.name,
    descriptionFa: definition.instruction,
    version,
  };
}
