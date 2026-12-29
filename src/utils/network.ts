const PRIVATE_V4 = [
  /^10\./,
  /^172\.(1[6-9]|2\d|3[01])\./,
  /^192\.168\./,
  /^127\./,
  /^169\.254\./,
  /^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./,
];

/** Private, loopback, link-local, or CGNAT addresses, matching the web explorer. */
export function isPrivateIp(ip: string): boolean {
  if (ip.includes(':')) return /^(fc|fd|fe80|::1$)/i.test(ip);
  return PRIVATE_V4.some((re) => re.test(ip));
}
