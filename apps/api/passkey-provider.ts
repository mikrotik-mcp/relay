import directory from "./passkey-providers.json" with { type: "json" };

const providers: Record<
  string,
  { name: string; icon?: number; dark?: number }
> = directory.providers;

// Display metadata only. An AAGUID is not proof of the provider's identity.
export function passkeyProvider(aaguid?: string) {
  const id = aaguid?.toLowerCase();
  if (!id || !Object.hasOwn(providers, id)) return;
  const { name, icon, dark } = providers[id];
  return {
    name,
    icon: icon === undefined ? undefined : directory.icons[icon],
    iconDark: dark === undefined ? undefined : directory.icons[dark],
  };
}
