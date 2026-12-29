// Refresh the offline display directory with bun scripts/passkey-providers.ts.
// The community list is being retired. Pin the snapshot that still includes its icons.
const fido = "https://c-mds.fidoalliance.org/";
const community =
  "https://raw.githubusercontent.com/passkeydeveloper/passkey-authenticator-aaguids/d6ec190a6127abfeeb51862755f4aefbc117c616/aaguid.json";

async function download(url: string, snapshot?: string) {
  if (snapshot) return Bun.file(snapshot).json();
  const response = await fetch(url, { signal: AbortSignal.timeout(30000) });
  if (!response.ok) throw Error(`${url} returned ${response.status}`);
  return response.json();
}

const [directory, supplemental] = await Promise.all([
  download(fido, Bun.argv[2]),
  download(community, Bun.argv[3]),
]);
const icons: string[] = [];
function iconIndex(src?: string) {
  if (!src) return;
  if (
    src.length > 150000 ||
    !/^data:image\/(?:png|svg\+xml);base64,[A-Za-z0-9+/]+={0,2}$/.test(src)
  )
    throw Error("Unexpected passkey icon format");
  const index = icons.indexOf(src);
  return index < 0 ? icons.push(src) - 1 : index;
}
const providers: Record<
  string,
  { name: string; icon?: number; dark?: number }
> = {};
for (const id of [
  ...new Set([...Object.keys(directory), ...Object.keys(supplemental)]),
].sort()) {
  if (id === "no") continue;
  if (!/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/.test(id))
    throw Error("Unexpected AAGUID");
  const row = directory[id];
  const extra = supplemental[id];
  const name = extra?.name ?? row?.friendlyNames?.["en-US"];
  if (!name) continue;
  const light = extra?.icon_light ?? row?.icon;
  const dark = extra?.icon_dark ?? row?.iconDark;
  providers[id] = {
    name,
    icon: iconIndex(light ?? dark),
    dark: dark !== light && light ? iconIndex(dark) : undefined,
  };
}
if (!directory.no || !providers["ea9b8d66-4d01-1d21-3ce4-b6b48cb575d4"])
  throw Error("Incomplete provider directory");
await Bun.write(
  new URL("../apps/api/passkey-providers.json", import.meta.url),
  JSON.stringify(
    { source: fido, revision: directory.no, community, providers, icons },
    null,
    2,
  ) + "\n",
);
console.log(
  Object.keys(providers).length,
  "authenticators,",
  icons.length,
  "icons",
);
