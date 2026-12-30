import { compareVersions, validate } from "compare-versions";
import cache from "memory-cache";
import { useTranslation } from "next-i18next/pages";
import Link from "next/link";
import useSWR from "swr";

const LATEST_RELEASE_CACHE_KEY = "latestRelease";
const FORK_UPDATE_CACHE_KEY = "forkUpdateStatus";
const FORK_UPDATE_CACHE_TTL_MS = 1800000;

export default function Version({ disableUpdateCheck = false }) {
  const { t, i18n } = useTranslation();

  const buildTime = process.env.NEXT_PUBLIC_BUILDTIME?.length
    ? process.env.NEXT_PUBLIC_BUILDTIME
    : new Date().toISOString();
  const revision = process.env.NEXT_PUBLIC_REVISION?.length ? process.env.NEXT_PUBLIC_REVISION : "dev";
  const version = process.env.NEXT_PUBLIC_VERSION?.length ? process.env.NEXT_PUBLIC_VERSION : "dev";

  // use Intl.DateTimeFormat to format the date
  const formatDate = (date) => {
    const options = {
      year: "numeric",
      month: "short",
      day: "numeric",
    };
    return new Intl.DateTimeFormat(i18n.language, options).format(new Date(date));
  };

  const isSemver = validate(version);
  const hasValidRevision = /^[0-9a-f]{7,40}$/i.test(revision);

  let latestRelease = isSemver ? cache.get(LATEST_RELEASE_CACHE_KEY) : null;
  const { data: releaseData } = useSWR(!isSemver || latestRelease || disableUpdateCheck ? null : "/api/releases");

  if (isSemver && releaseData) {
    latestRelease = releaseData?.[0];
    // cache the latest release for 1h
    cache.put(LATEST_RELEASE_CACHE_KEY, latestRelease, 3600000);
  }

  let forkUpdate = !isSemver ? cache.get(FORK_UPDATE_CACHE_KEY) : null;
  const shouldCheckFork = !isSemver && hasValidRevision && !forkUpdate && !disableUpdateCheck;
  const { data: forkUpdateData } = useSWR(shouldCheckFork ? "/api/admin/update" : null, {
    revalidateOnFocus: false,
    dedupingInterval: FORK_UPDATE_CACHE_TTL_MS,
  });

  if (!isSemver && forkUpdateData && !Array.isArray(forkUpdateData) && typeof forkUpdateData === "object") {
    if (!forkUpdateData.checkError) {
      forkUpdate = forkUpdateData;
      cache.put(FORK_UPDATE_CACHE_KEY, forkUpdate, FORK_UPDATE_CACHE_TTL_MS);
    }
  }

  const hasReleaseUpdate = Boolean(isSemver && latestRelease && compareVersions(latestRelease.tag_name, version) > 0);
  const hasForkUpdate = Boolean(!isSemver && forkUpdate && forkUpdate.hasUpdate === true);
  const hasUpdate = hasReleaseUpdate || hasForkUpdate;

  let updateTitle = t("Update Available");
  if (hasForkUpdate) {
    const shortRev = forkUpdate?.latest?.shortRevision;
    const msg = forkUpdate?.latest?.message;
    if (shortRev) {
      updateTitle = `发现新版本 (${shortRev})${msg ? `: ${msg}` : ""}，点击前往系统更新`;
    } else {
      updateTitle = "发现新版本，点击前往系统更新";
    }
  }

  const badgeClassName =
    "version-new-badge absolute -top-2 right-0 inline-flex items-center gap-0.5 px-1 py-[1px] rounded-full text-[8px] font-bold leading-none tracking-wide uppercase text-white bg-gradient-to-r from-rose-500 via-pink-500 to-amber-500 hover:scale-105 transition-transform select-none";

  const badgeContent = (
    <>
      <span className="relative flex h-1 w-1 shrink-0">
        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-white opacity-75" />
        <span className="relative inline-flex rounded-full h-1 w-1 bg-white" />
      </span>
      <span>NEW</span>
    </>
  );

  return (
    <div id="version" className={`relative inline-flex flex-row items-center ${hasUpdate ? "pr-7" : ""}`}>
      <span className="text-xs text-theme-500 dark:text-theme-400">
        {version === "main" || version === "dev" || version === "nightly" ? (
          <>
            {version} ({revision.substring(0, 7)}, {formatDate(buildTime)})
          </>
        ) : (
          <a
            href={`https://github.com/gethomepage/homepage/releases/tag/${version}`}
            target="_blank"
            rel="noopener noreferrer"
            className="ml-2 text-xs text-theme-500 dark:text-theme-400 flex flex-row items-center"
          >
            {version} ({revision.substring(0, 7)}, {formatDate(buildTime)})
          </a>
        )}
      </span>
      {hasForkUpdate && (
        <Link href="/admin?tab=update" title={updateTitle} aria-label={updateTitle} className={badgeClassName}>
          {badgeContent}
        </Link>
      )}
      {!hasForkUpdate && hasReleaseUpdate && (
        <a
          href={latestRelease.html_url}
          target="_blank"
          rel="noopener noreferrer"
          title={updateTitle}
          aria-label={updateTitle}
          className={badgeClassName}
        >
          {badgeContent}
        </a>
      )}
    </div>
  );
}
