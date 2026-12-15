const dns = require("dns").promises;

jest.mock("dns", () => ({
  promises: {
    lookup: jest.fn(),
  },
}));

const { validatePublicUrl, isPublicIp } = require("../services/safeUrlService");

describe("SSRF Protection — safeUrlService", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test("isPublicIp identifies public vs private/reserved IPv4 and IPv6 addresses", () => {
    expect(isPublicIp("8.8.8.8")).toBe(true);
    expect(isPublicIp("1.1.1.1")).toBe(true);
    expect(isPublicIp("2606:4700:4700::1111")).toBe(true);

    expect(isPublicIp("127.0.0.1")).toBe(false);
    expect(isPublicIp("10.0.0.1")).toBe(false);
    expect(isPublicIp("172.16.0.1")).toBe(false);
    expect(isPublicIp("192.168.1.1")).toBe(false);
    expect(isPublicIp("169.254.169.254")).toBe(false);
    expect(isPublicIp("100.64.0.1")).toBe(false);
    expect(isPublicIp("0.0.0.0")).toBe(false);
    expect(isPublicIp("::1")).toBe(false);
    expect(isPublicIp("::ffff:127.0.0.1")).toBe(false);
    expect(isPublicIp("::ffff:169.254.169.254")).toBe(false);
    expect(isPublicIp("fc00::1")).toBe(false);
    expect(isPublicIp("fe80::1")).toBe(false);
  });

  test("blocks non-HTTP/HTTPS protocols and embedded credentials", async () => {
    await expect(validatePublicUrl("ftp://example.com")).rejects.toThrow(
      /Only HTTP and HTTPS/i
    );
    await expect(validatePublicUrl("file:///etc/passwd")).rejects.toThrow(
      /Only HTTP and HTTPS/i
    );
    await expect(
      validatePublicUrl("https://user:pass@example.com")
    ).rejects.toThrow(/Embedded credentials/i);
  });

  test("blocks localhost, trailing-dot localhost, .local, and .internal domains", async () => {
    for (const url of [
      "http://localhost:5000/api",
      "http://localhost./api",
      "http://api.localhost/test",
      "http://printer.local",
      "http://metadata.google.internal/computeMetadata/v1/",
      "http://service.internal",
    ]) {
      await expect(validatePublicUrl(url)).rejects.toThrow(
        /Local or internal addresses/i
      );
    }
  });

  test("blocks IP literals pointing to private, loopback, or metadata ranges", async () => {
    for (const url of [
      "http://127.0.0.1:8080",
      "http://169.254.169.254/latest/meta-data/",
      "http://10.0.0.5/admin",
      "http://192.168.1.10",
      "http://[::1]:3000",
      "http://[::ffff:127.0.0.1]/",
    ]) {
      await expect(validatePublicUrl(url)).rejects.toThrow(
        /Private or reserved IP/i
      );
    }
  });

  test("rejects hostname if any resolved DNS address is private", async () => {
    dns.lookup.mockResolvedValueOnce([
      { address: "93.184.216.34", family: 4 },
      { address: "10.0.0.1", family: 4 },
    ]);

    await expect(
      validatePublicUrl("https://dual-homed.example.com/health")
    ).rejects.toThrow(/Private or reserved IP/i);
  });

  test("accepts and pins public hostname resolving to public IPv4/IPv6", async () => {
    dns.lookup.mockResolvedValueOnce([
      { address: "2606:4700:4700::1111", family: 6 },
      { address: "1.1.1.1", family: 4 },
    ]);

    const result = await validatePublicUrl("https://api.example.com/health");
    expect(result.hostname).toBe("api.example.com");
    expect(result.address).toBe("1.1.1.1");
    expect(result.family).toBe(4);
  });
});
