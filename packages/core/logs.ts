const patterns = [
  [
    "login failure",
    /login failure|failed (login|password)|authentication failed/i,
  ],
  ["link down", /link down|disconnected|lost carrier/i],
  ["link up", /link up|connected/i],
  ["routing", /\b(bgp|ospf|route|routing)\b/i],
  ["vpn", /wireguard|l2tp|ipsec|tunnel|handshake/i],
  ["firewall", /firewall|packet drop/i],
  ["reboot", /reboot|restart|power outage/i],
  ["dhcp", /dhcp/i],
  ["dns", /\bdns\b/i],
] as const;
export function classify(line: string) {
  const level =
    line
      .match(/\b(critical|error|warning|warn|info|debug)\b/i)?.[1]
      .toLowerCase() ?? "unknown";
  const topic = patterns.find(([, r]) => r.test(line))?.[0] ?? "other";
  const stamp = line.match(/(?:\d{4}-\d\d-\d\d[T ])?\d\d:\d\d:\d\d/)?.[0];
  return { level, topic, stamp };
}
export function cluster(lines: string[], search: string) {
  const counts = new Map<
    string,
    { count: number; first?: string; last?: string }
  >();
  for (const line of lines) {
    if (
      !line.trim() ||
      !line.toLowerCase().includes(search.trim().toLowerCase())
    )
      continue;
    const { level, topic, stamp } = classify(line),
      key = level + " · " + topic;
    const group = counts.get(key) ?? { count: 0, first: stamp };
    group.count++;
    group.last = stamp;
    counts.set(key, group);
  }
  return [...counts].sort((a, b) => b[1].count - a[1].count);
}
