import { expect, test } from "vitest";
import { companyWebsite } from "@/lib/baserow/website";
import { readOfficialCompanyWebsite } from "@/lib/baserow/profile-web";

test.each([null, "", "  "])("missing Website %j uses the source Website Domain", website => {
  expect(companyWebsite(website, "flexprorenovation.com")).toBe("https://flexprorenovation.com/");
});

test("explicit Website wins over a different domain and retains its page", () => {
  expect(companyWebsite(" https://official.example.com/about ", "other.example.com"))
    .toBe("https://official.example.com/about");
  // Invalid explicit values remain subject to the existing reader's denial;
  // they must not silently fall back to another source identity.
  expect(companyWebsite("http://official.example.com", "other.example.com")).toBe("http://official.example.com");
});

test("domain fallback accepts ordinary hostnames and trims case/outer whitespace", () => {
  expect(companyWebsite(null, " WWW.FlexProRenovation.COM ")).toBe("https://www.flexprorenovation.com/");
  expect(companyWebsite(null, "my-company.example.com")).toBe("https://my-company.example.com/");
});

test.each([null, "", "localhost", "host.internal", "127.0.0.1", "2130706433", "[::1]",
  "user:secret@example.com", "example.com:8443", "example.com/path", "example.com?token=secret",
  "example.com#fragment", "https://example.com", "//example.com", "example.com\\path", "example.com\n.evil.com",
  "-invalid.com", "invalid-.com", "invalid..com", "example.com.", `${"a".repeat(64)}.com`])(
  "invalid or unsafe bare domain %j is not promoted into a website", domain => {
    expect(companyWebsite("", domain)).toBeNull();
  });

test("a syntactically valid fallback still cannot connect to a private DNS address", async () => {
  let requests = 0;
  await expect(readOfficialCompanyWebsite(companyWebsite(null, "example.com")!, { transport: {
    resolve: async () => [{ address: "127.0.0.1", family: 4 }],
    read: async () => { requests++; throw new Error("Must never connect"); },
  } })).rejects.toMatchObject({ code: "unsafe_destination" });
  expect(requests).toBe(0);
});
