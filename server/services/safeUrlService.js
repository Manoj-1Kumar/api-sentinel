const dns = require("dns").promises;
const net = require("net");
const ipaddr = require("ipaddr.js");

const BLOCKED_HOSTNAMES = new Set([
  "localhost",
  "localhost.localdomain",
  "metadata.google.internal",
  "metadata.goog",
]);

const isPublicIp = (ipString) => {
  try {
    const parsed = ipaddr.process(ipString);
    return parsed.range() === "unicast";
  } catch {
    return false;
  }
};

const validatePublicUrl = async (urlString) => {
  let parsedUrl;

  try {
    parsedUrl = new URL(urlString);
  } catch {
    throw new Error("Invalid URL");
  }

  if (!["http:", "https:"].includes(parsedUrl.protocol)) {
    throw new Error("Only HTTP and HTTPS are allowed");
  }

  if (parsedUrl.username || parsedUrl.password) {
    throw new Error("Embedded credentials are not allowed");
  }

  const rawHostname = parsedUrl.hostname.replace(/^\[|\]$/g, "").toLowerCase();

  if (!rawHostname || rawHostname.includes("%")) {
    throw new Error("Invalid hostname");
  }

  // Strip trailing DNS root dot (e.g., "localhost.") before hostname checks
  const hostname = rawHostname.replace(/\.+$/, "");

  if (
    !hostname ||
    BLOCKED_HOSTNAMES.has(hostname) ||
    hostname.endsWith(".localhost") ||
    hostname.endsWith(".local") ||
    hostname.endsWith(".internal") ||
    hostname.endsWith(".localdomain") ||
    hostname.endsWith(".arpa")
  ) {
    throw new Error("Local or internal addresses are not allowed");
  }

  let addresses;

  if (net.isIP(hostname)) {
    addresses = [{ address: hostname }];
  } else {
    try {
      addresses = await dns.lookup(hostname, {
        all: true,
        verbatim: true,
      });
    } catch {
      throw new Error("Unable to resolve hostname");
    }
  }

  if (!addresses || !addresses.length) {
    throw new Error("No IP addresses found");
  }

  // Reject the entire hostname if ANY resolved IPv4/IPv6 address is non-public.
  for (const item of addresses) {
    if (!isPublicIp(item.address)) {
      throw new Error("Private or reserved IP addresses are blocked");
    }
  }

  // Prefer IPv4 when available for broader outbound host compatibility, while pinning the validated IP.
  const selected =
    addresses.find((item) => net.isIPv4(item.address)) || addresses[0];

  return {
    parsedUrl,
    hostname: rawHostname,
    address: selected.address,
    family: net.isIP(selected.address),
  };
};

module.exports = { validatePublicUrl, isPublicIp };