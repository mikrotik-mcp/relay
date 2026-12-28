import { entries, entry, get, uid, turns, accounts } from "../db";
import { connection } from "./security";

export class NotRun extends Error {
  constructor(
    readonly request: string,
    readonly rejected = false,
  ) {
    super(rejected ? "rejected" : "waiting");
  }
}
export function checkNotRun(text: string) {
  const request = text.match(
    /^Not run: (?:this [\w-]+ change needs a person to approve it\. Request |request )(apr_[0-9a-f]{8}) (?:now waits|still waits)/im,
  );
  if (request) throw new NotRun(request[1]);
  if (/^Not run: a person rejected this change/im.test(text))
    throw new NotRun("", true);
  if (/pending.*approval.*not run|not run.*pending.*approval/i.test(text))
    throw new NotRun("");
}

export async function humanConfirmation(
  scope: string,
  key: string,
  expires: number,
) {
  const where = { scope, kind: "approval", key };
  const nonce = uid();
  const until = Math.min(expires, Date.now() + 55000);
  const opened = await entries.updateOne(
    { ...where, "data.status": "dispatched" },
    {
      $set: {
        "data.status": "confirm",
        "data.challenge": nonce,
        "data.until": until,
      },
    },
  );
  if (!opened.modifiedCount) return false;
  while (Date.now() < until) {
    const row = await entries.findOne({ ...where, "data.challenge": nonce });
    if (!row || row.data.status !== "confirm") break;
    if (typeof row.data.response === "boolean") {
      const consumed = await entries.updateOne(
        { ...where, "data.status": "confirm", "data.challenge": nonce },
        {
          $set: { "data.status": "dispatched" },
          $unset: { "data.challenge": "", "data.response": "" },
        },
      );
      return (
        !!consumed.modifiedCount && row.data.response && Date.now() < until
      );
    }
    await Bun.sleep(200);
  }
  return false;
}
export async function answer(
  scope: string,
  key: string,
  challenge: string,
  approve: boolean,
) {
  const result = await entries.updateOne(
    {
      scope,
      kind: "approval",
      key,
      "data.status": "confirm",
      "data.challenge": challenge,
      "data.until": { $gt: Date.now() },
      "data.response": { $exists: false },
    },
    { $set: { "data.response": approve } },
  );
  if (!result.modifiedCount) throw Error("stale");
  await entries.insertOne(
    entry(scope, "audit", uid(), { key, challenge, approve }),
  );
}
async function reviewer(scope: string) {
  const [workspace, login] = scope.split("/");
  if (
    !(await accounts.findOne({
      workspace,
      login,
      active: true,
      role: { $in: ["operator", "admin"] },
    }))
  )
    throw Error("role");
  return {
    kind: "approval",
    scope: { $regex: "^" + workspace + "/", $ne: scope },
    "data.status": "waiting",
    "data.request": { $regex: "^apr_[a-f0-9]{8}$" },
    "data.expires": { $gt: Date.now() },
    "data.continued": { $ne: true },
  };
}
export async function inbox(scope: string) {
  const candidates = await entries
    .find(await reviewer(scope))
    .limit(50)
    .toArray();
  const items = [];
  for (const { data, key, scope: owner } of candidates) {
    const p = await connection(scope, data.mcp).catch(() => null);
    if (!p?.devices.includes(data.device)) continue;
    items.push({
      key,
      status: "waiting",
      request: data.request,
      localReview: data.localReview,
      device: data.device,
      before: data.before,
      name: data.name,
      args: data.args,
      tool: data.tool,
      expires: data.expires,
      owner: owner.split("/")[1],
    });
  }
  return items;
}
export async function secondReview(
  scope: string,
  key: string,
  request: string,
  approve: boolean,
) {
  const filter = { ...(await reviewer(scope)), key, "data.request": request };
  const row = await entries.findOne(filter);
  if (
    !row ||
    !(await connection(scope, row.data.mcp)).devices.includes(row.data.device)
  )
    throw Error("denied");
  const status = approve ? "reviewed" : "rejected";
  const r = await entries.updateOne(
    { ...filter, _id: row._id },
    { $set: { "data.reviewer": scope, "data.status": status } },
  );
  if (!r.modifiedCount) throw Error("stale");
  await entries.insertOne(
    entry(row.scope, "audit", uid(), {
      key,
      request,
      reviewer: scope,
      approve,
    }),
  );
  await turns.updateOne(
    { scope: row.scope, key: row.data.run, status: "waiting" },
    { $set: { status } },
  );
}
export async function canResume(scope: string, key: string) {
  const row = await get(scope, "approval", key);
  if (
    !row ||
    row.data.status !== "reviewed" ||
    row.data.continued ||
    row.data.reviewer === scope
  )
    throw Error("denied");
  const other = row.data.reviewer;
  await reviewer(other);
  if (
    other.split("/")[0] !== scope.split("/")[0] ||
    !(await connection(other, row.data.mcp)).devices.includes(row.data.device)
  )
    throw Error("denied");
}
