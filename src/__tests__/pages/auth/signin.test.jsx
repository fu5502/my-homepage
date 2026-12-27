// @vitest-environment jsdom

import { render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

const { getSettingsMock } = vi.hoisted(() => ({
  getSettingsMock: vi.fn(),
}));

vi.mock("utils/config/config", () => ({
  getSettings: getSettingsMock,
}));

vi.mock("next/router", () => ({
  useRouter: () => ({
    query: {},
  }),
}));

import { getProviders } from "next-auth/react";
import SignInPage, { getServerSideProps } from "pages/auth/signin";

describe("pages/auth/signin", () => {
  it("renders an error state when no providers are configured", async () => {
    render(
      <SignInPage
        providers={{}}
        settings={{
          theme: "dark",
          color: "slate",
          title: "Homepage",
        }}
      />,
    );

    expect(screen.getByText("未配置登录鉴权")).toBeInTheDocument();

    await waitFor(() => {
      expect(document.documentElement.classList.contains("dark")).toBe(true);
      expect(document.documentElement.classList.contains("scheme-dark")).toBe(true);
      expect(document.documentElement.classList.contains("theme-slate")).toBe(true);
    });
  });

  it("renders provider buttons when providers are available", () => {
    render(
      <SignInPage
        providers={{
          oidc: { id: "oidc", name: "OIDC" },
        }}
        settings={{
          theme: "light",
          color: "emerald",
          title: "My Dashboard",
        }}
      />,
    );

    expect(screen.getByText("需要登录验证")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /使用 OIDC 登录/i })).toBeInTheDocument();
  });

  it("rewrites local wallpaper to public endpoint and applies inline backdropFilter", () => {
    render(
      <SignInPage
        providers={{
          credentials: { id: "credentials", name: "Password", type: "credentials" },
        }}
        settings={{
          theme: "dark",
          color: "slate",
          title: "My NAS",
          cardRadius: 18,
          background: {
            image: "/api/assets/wallpapers/hero.jpg",
            blur: 12,
            lightOpacity: 90,
            darkOpacity: 40,
          },
        }}
      />,
    );

    const bgEl = document.querySelector("#background");
    expect(bgEl?.style.backgroundImage).toContain("/api/public/wallpaper?v=hero.jpg");
    expect(bgEl?.style.backgroundImage).toContain("0.6");
    expect(document.querySelector("main")?.style.backdropFilter).toBe("blur(12px)");
  });

  it("getServerSideProps returns providers and only public sign-in settings", async () => {
    getProviders.mockResolvedValueOnce({ foo: { id: "foo", name: "Foo" } });
    getSettingsMock.mockReturnValueOnce({
      theme: "dark",
      color: "slate",
      title: "Homepage",
      background: { image: "background.jpg", opacity: 20 },
      backgroundOpacity: 10,
      providers: {
        longhorn: {
          username: "admin",
          password: "secret",
        },
      },
      layout: { Internal: { style: "row" } },
    });

    const res = await getServerSideProps({});

    expect(getProviders).toHaveBeenCalled();
    expect(getSettingsMock).toHaveBeenCalled();
    expect(res).toEqual({
      props: {
        providers: { foo: { id: "foo", name: "Foo" } },
        settings: {
          theme: "dark",
          color: "slate",
          title: "Homepage",
          background: { image: "background.jpg", opacity: 20 },
          backgroundOpacity: 10,
        },
      },
    });
    expect(res.props.settings).not.toHaveProperty("providers");
    expect(res.props.settings).not.toHaveProperty("layout");
  });
});
