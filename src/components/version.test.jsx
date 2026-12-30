// @vitest-environment jsdom

import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { cache, cv, useSWR } = vi.hoisted(() => ({
  cache: {
    get: vi.fn(),
    put: vi.fn(),
  },
  cv: {
    validate: vi.fn(),
    compareVersions: vi.fn(),
  },
  useSWR: vi.fn(),
}));

vi.mock("memory-cache", () => ({
  default: cache,
}));

vi.mock("compare-versions", () => ({
  validate: cv.validate,
  compareVersions: cv.compareVersions,
}));

vi.mock("swr", () => ({
  default: useSWR,
}));

import Version from "./version";

describe("components/version", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.NEXT_PUBLIC_VERSION = "dev";
    process.env.NEXT_PUBLIC_REVISION = "abcdef012345";
    process.env.NEXT_PUBLIC_BUILDTIME = "2020-01-01T00:00:00.000Z";
  });

  it("renders non-link version text for dev/main/nightly", () => {
    cv.validate.mockReturnValue(false);
    cache.get.mockReturnValue(null);
    useSWR.mockReturnValue({ data: undefined });

    render(<Version />);

    expect(screen.getByText(/dev \(abcdef0/)).toBeInTheDocument();
    expect(screen.queryAllByRole("link")).toHaveLength(0);
  });

  it("renders tag link and shows update available when a newer release exists", () => {
    process.env.NEXT_PUBLIC_VERSION = "1.2.3";
    cv.validate.mockReturnValue(true);
    cache.get.mockReturnValue(null);
    useSWR.mockReturnValue({
      data: [{ tag_name: "1.2.4", html_url: "http://example.com/release" }],
    });
    cv.compareVersions.mockReturnValue(1);

    render(<Version />);

    const links = screen.getAllByRole("link");
    expect(links.find((a) => a.getAttribute("href")?.includes("/releases/tag/1.2.3"))).toBeTruthy();
    expect(links.find((a) => a.getAttribute("href") === "http://example.com/release")).toBeTruthy();
  });

  it("falls back build time to the current date when NEXT_PUBLIC_BUILDTIME is missing", () => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(new Date("2021-01-02T12:00:00.000Z"));
      process.env.NEXT_PUBLIC_BUILDTIME = "";

      cv.validate.mockReturnValue(false);
      cache.get.mockReturnValue(null);
      useSWR.mockReturnValue({ data: undefined });

      render(<Version />);

      expect(screen.getByText(/2021/)).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  it("shows an animated NEW badge linking to /admin?tab=update when fork update is available", () => {
    process.env.NEXT_PUBLIC_VERSION = "main";
    process.env.NEXT_PUBLIC_REVISION = "abcdef012345";
    cv.validate.mockReturnValue(false);
    cache.get.mockReturnValue(null);
    useSWR.mockImplementation((key) => {
      if (key === "/api/admin/update") {
        return {
          data: {
            hasUpdate: true,
            latest: { shortRevision: "9999999", message: "feat: demo" },
          },
        };
      }
      return { data: undefined };
    });

    render(<Version />);

    const badgeLink = screen.getByText("NEW").closest("a");
    expect(badgeLink).toBeTruthy();
    expect(badgeLink?.getAttribute("href")).toBe("/admin?tab=update");
    expect(badgeLink?.className).toContain("version-new-badge");
    expect(badgeLink?.getAttribute("title")).toContain("9999999");
  });

  it("hides the NEW badge when up to date or disableUpdateCheck is true", () => {
    process.env.NEXT_PUBLIC_VERSION = "main";
    process.env.NEXT_PUBLIC_REVISION = "abcdef012345";
    cv.validate.mockReturnValue(false);
    cache.get.mockReturnValue(null);
    useSWR.mockImplementation((key) => {
      if (key === "/api/admin/update") {
        return { data: { hasUpdate: false } };
      }
      return { data: undefined };
    });

    const { rerender } = render(<Version />);
    expect(screen.queryByText("NEW")).toBeNull();

    useSWR.mockClear();
    rerender(<Version disableUpdateCheck />);
    expect(screen.queryByText("NEW")).toBeNull();
    expect(useSWR.mock.calls.every(([key]) => key === null)).toBe(true);
  });
});
