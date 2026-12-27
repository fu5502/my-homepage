import { getProviders, signIn } from "next-auth/react";
import Head from "next/head";
import { useRouter } from "next/router";
import { useEffect, useMemo, useState } from "react";
import { BiLockAlt, BiMoon, BiShieldQuarter, BiSun } from "react-icons/bi";

import { getSettings } from "utils/config/config";
import { getAppearanceProps, resolveBackgroundState } from "utils/styles/appearance";

const PUBLIC_SIGN_IN_SETTINGS = [
  "theme",
  "color",
  "title",
  "background",
  "backgroundOpacity",
  "cardRadius",
  "cardOpacity",
];

export default function SignIn({ providers, settings }) {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState(false);
  const [previewTheme, setPreviewTheme] = useState(settings?.theme || "dark");
  const color = settings?.color || "slate";
  const title = settings?.title || "我的导航面板";

  const callbackUrl = useMemo(() => {
    const value = router.query?.callbackUrl;
    return typeof value === "string" && value.startsWith("/") && !value.startsWith("//") ? value : "/";
  }, [router.query?.callbackUrl]);
  const error = router.query?.error;

  const { backgroundImage, opacity, backdropFilter } = useMemo(
    () => resolveBackgroundState(settings, previewTheme, { forPublicSignIn: true }),
    [settings, previewTheme],
  );
  const { style: appearanceStyle, dataAttrs: appearanceDataAttrs } = useMemo(
    () => getAppearanceProps(settings),
    [settings],
  );

  useEffect(() => {
    const html = document.documentElement;
    const body = document.body;

    html.classList.remove("dark", "scheme-dark", "scheme-light");
    html.classList.toggle("dark", previewTheme === "dark");
    html.classList.add(previewTheme === "dark" ? "scheme-dark" : "scheme-light");

    const desiredThemeClass = `theme-${color}`;
    const themeClassesToRemove = Array.from(html.classList).filter(
      (cls) => cls.startsWith("theme-") && cls !== desiredThemeClass,
    );
    if (themeClassesToRemove.length) {
      html.classList.remove(...themeClassesToRemove);
    }
    if (!html.classList.contains(desiredThemeClass)) {
      html.classList.add(desiredThemeClass);
    }

    body.style.backgroundImage = "";
    body.style.backgroundColor = "";
    body.style.backgroundAttachment = "";
  }, [color, previewTheme]);

  const cardRadiusStyle = appearanceStyle["--card-radius"]
    ? { borderRadius: appearanceStyle["--card-radius"] }
    : undefined;

  const toggleTheme = () => setPreviewTheme((prev) => (prev === "dark" ? "light" : "dark"));

  const renderBackdrop = () => (
    <>
      {backgroundImage ? (
        <div
          id="background"
          aria-hidden="true"
          className="fixed inset-0 z-0 bg-cover bg-center"
          style={{
            backgroundImage: `linear-gradient(rgb(var(--bg-color) / ${opacity}), rgb(var(--bg-color) / ${opacity})), url('${backgroundImage}')`,
          }}
        />
      ) : (
        <div
          aria-hidden="true"
          className="fixed inset-0 z-0 bg-gradient-to-br from-theme-100 via-theme-50 to-theme-200 dark:from-slate-950 dark:via-slate-900 dark:to-theme-950"
        />
      )}
    </>
  );

  if (!providers || Object.keys(providers).length === 0) {
    return (
      <>
        <Head>
          <title>登录 · {title}</title>
        </Head>
        {renderBackdrop()}
        <main
          className="fixed inset-0 z-10 flex items-center justify-center px-6 py-12 overflow-auto"
          style={backdropFilter ? { backdropFilter, WebkitBackdropFilter: backdropFilter } : undefined}
          {...appearanceDataAttrs}
        >
          <div
            style={cardRadiusStyle}
            className="relative w-full max-w-md overflow-hidden rounded-3xl border border-white/50 bg-white/75 p-8 text-center shadow-2xl shadow-black/15 backdrop-blur-xl dark:border-white/10 dark:bg-slate-900/75"
          >
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-theme-500/15 text-theme-600 dark:text-theme-300">
              <BiShieldQuarter className="h-6 w-6" />
            </div>
            <h1 className="mt-5 text-xl font-semibold text-gray-900 dark:text-slate-100">未配置登录鉴权</h1>
            <p className="mt-2 text-sm text-gray-600 dark:text-slate-400">
              OIDC 或密码鉴权未启用或配置不完整，请检查环境变量。
            </p>
          </div>
        </main>
      </>
    );
  }

  const passwordProvider = Object.values(providers).find((provider) => provider.type === "credentials");
  const hasPasswordProvider = Boolean(passwordProvider);

  return (
    <>
      <Head>
        <title>登录 · {title}</title>
      </Head>
      {renderBackdrop()}
      <main
        className="fixed inset-0 z-10 flex items-center justify-center px-5 py-10 overflow-auto"
        style={backdropFilter ? { backdropFilter, WebkitBackdropFilter: backdropFilter } : undefined}
        {...appearanceDataAttrs}
      >
        <div
          style={cardRadiusStyle}
          className="relative w-full max-w-md overflow-hidden rounded-3xl border border-white/55 bg-white/78 p-8 shadow-2xl shadow-black/15 backdrop-blur-xl dark:border-white/12 dark:bg-slate-900/72"
        >
          <button
            type="button"
            onClick={toggleTheme}
            title={previewTheme === "dark" ? "切换为浅色外观" : "切换为深色外观"}
            aria-label={previewTheme === "dark" ? "切换为浅色外观" : "切换为深色外观"}
            className="absolute right-5 top-5 flex h-9 w-9 items-center justify-center rounded-full border border-black/5 bg-white/60 text-gray-700 transition hover:bg-white dark:border-white/10 dark:bg-white/10 dark:text-slate-200 dark:hover:bg-white/20"
          >
            {previewTheme === "dark" ? <BiSun className="h-4 w-4" /> : <BiMoon className="h-4 w-4" />}
          </button>

          <div className="flex flex-col items-center text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-theme-500/15 text-theme-600 dark:text-theme-300">
              <BiLockAlt className="h-6 w-6" />
            </div>
            <span className="mt-4 inline-flex items-center rounded-full border border-theme-500/25 bg-theme-500/10 px-3 py-0.5 text-[11px] font-medium tracking-wider text-theme-700 dark:text-theme-300">
              需要登录验证
            </span>
            <h1 className="mt-3 text-2xl font-semibold text-gray-900 dark:text-slate-100">{title}</h1>
            <p className="mt-1.5 text-sm text-gray-600 dark:text-slate-400">请输入访问密码以进入仪表盘</p>
          </div>

          <div className="mt-7 space-y-3">
            {hasPasswordProvider && (
              <form
                className="space-y-4"
                onSubmit={async (event) => {
                  event.preventDefault();
                  setSubmitting(true);
                  setSubmitError(false);
                  try {
                    const result = await signIn(passwordProvider?.id ?? "credentials", {
                      redirect: false,
                      callbackUrl,
                      password,
                    });
                    if (result?.ok && !result?.error) {
                      window.location.assign(callbackUrl);
                    } else {
                      setSubmitError(true);
                    }
                  } catch {
                    setSubmitError(true);
                  } finally {
                    setSubmitting(false);
                  }
                }}
              >
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-gray-700 dark:text-slate-300">访问密码</label>
                  <input
                    type="password"
                    name="password"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    autoComplete="current-password"
                    placeholder="请输入密码"
                    className="w-full rounded-xl border border-gray-200/90 bg-white/90 px-4 py-3 text-base sm:text-sm text-gray-900 shadow-sm outline-none transition focus:border-theme-500 focus:ring-2 focus:ring-theme-500/25 dark:border-white/10 dark:bg-slate-950/60 dark:text-slate-100"
                    required
                  />
                </div>
                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full rounded-xl bg-theme-600 px-4 py-3 text-sm font-semibold text-white shadow-lg shadow-theme-600/20 transition hover:bg-theme-500 disabled:opacity-60 disabled:cursor-wait focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-theme-500"
                >
                  {submitting ? "登录中…" : "立即登录"}
                </button>
              </form>
            )}
            {!hasPasswordProvider &&
              Object.values(providers).map((provider) => (
                <button
                  key={provider.id}
                  type="button"
                  onClick={() => signIn(provider.id, { callbackUrl })}
                  className="w-full rounded-xl bg-theme-600 px-4 py-3 text-sm font-semibold text-white shadow-lg shadow-theme-600/20 transition hover:bg-theme-500 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-theme-500"
                >
                  使用 {provider.name} 登录
                </button>
              ))}
          </div>

          {hasPasswordProvider && (error || submitError) && (
            <p className="mt-4 rounded-xl border border-red-200 bg-red-50/90 px-3 py-2 text-center text-xs text-red-700 dark:border-red-800/60 dark:bg-red-950/50 dark:text-red-200">
              密码错误，请重新输入
            </p>
          )}
        </div>
      </main>
    </>
  );
}

export async function getServerSideProps() {
  const providers = await getProviders();
  const homepageSettings = getSettings();
  const settings = Object.fromEntries(
    PUBLIC_SIGN_IN_SETTINGS.filter((key) => Object.prototype.hasOwnProperty.call(homepageSettings, key)).map((key) => [
      key,
      homepageSettings[key],
    ]),
  );
  return {
    props: { providers, settings },
  };
}
