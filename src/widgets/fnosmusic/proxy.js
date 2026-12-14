import cache from "memory-cache";

import getServiceWidget from "utils/config/service-helpers";
import createLogger from "utils/logger";
import { httpProxy } from "utils/proxy/http";

const proxyName = "fnosmusicProxyHandler";
const logger = createLogger(proxyName);

const STATS_FRESH_TTL_MS = 60 * 1000;
const STATS_STALE_TTL_MS = 10 * 60 * 1000;
const PLAY_HISTORY_FRESH_TTL_MS = 15 * 1000;
const PLAY_HISTORY_STALE_TTL_MS = 10 * 60 * 1000;
const REQUEST_TIMEOUT_MS = 5000;
const HELPER_TIMEOUT_MS = 2000;
const MAX_RETRIES = 2;
const RETRY_BASE_DELAY_MS = 250;

const inFlightStats = new Map();
const trackedCacheKeys = new Set();

export function clearFnosmusicCache() {
  inFlightStats.clear();
  for (const key of trackedCacheKeys) {
    cache.del(key);
  }
  trackedCacheKeys.clear();
}

function putCache(key, value, ttl) {
  trackedCacheKeys.add(key);
  cache.put(key, value, ttl);
}

function clearWidgetCache(cacheBaseKey) {
  const keys = [
    `${cacheBaseKey}:stats:fresh`,
    `${cacheBaseKey}:stats:stale`,
    `${cacheBaseKey}:history:fresh`,
    `${cacheBaseKey}:history:stale`,
  ];
  for (const key of keys) {
    cache.del(key);
    trackedCacheKeys.delete(key);
  }
}

function isAuthStatus(status) {
  return status === 401 || status === 403;
}

function isRetryableStatus(status) {
  return status >= 500 || status === 429;
}

function createHttpError(message, status, retryable = false) {
  const err = new Error(message);
  err.status = status;
  err.retryable = retryable;
  return err;
}

function sleep(ms) {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

export default async function fnosmusicProxyHandler(req, res) {
  const { group, service, index } = req.query;

  if (!group || !service) {
    logger.debug("Invalid or missing service '%s' or group '%s'", service, group);
    return res.status(400).json({ error: "Invalid proxy service type" });
  }

  const widget = await getServiceWidget(group, service, index);

  if (!widget) {
    logger.debug("Invalid or missing widget for service '%s' in group '%s'", service, group);
    return res.status(400).json({ error: "Invalid proxy service type" });
  }

  if (!widget.key) {
    logger.debug("Invalid or missing key for service '%s' in group '%s'", service, group);
    return res.status(400).json({ error: "Missing widget key" });
  }

  const cleanUrl = (widget.url || "").replace(/\/+$/, "");
  if (!cleanUrl) {
    return res.status(400).json({ error: "Missing widget url" });
  }

  const baseApiUrl = cleanUrl.endsWith("/music") ? `${cleanUrl}/api/v1` : `${cleanUrl}/music/api/v1`;
  const cacheBaseKey = `${proxyName}:${group}:${service}:${index ?? 0}:${cleanUrl}`;

  let helperUrl = null;
  try {
    const parsed = new URL(cleanUrl);
    helperUrl = `${parsed.protocol}//${parsed.hostname}:5669/now-playing`;
  } catch {
    // ignore
  }

  const headers = {
    "content-type": "application/json",
    Cookie: `music-token=${widget.key}`,
    ...(widget.customHeaders || {}),
  };

  async function fetchEndpoint(apiPath) {
    const targetUrl = new URL(apiPath);

    for (let attempt = 0; attempt <= MAX_RETRIES; attempt += 1) {
      if (attempt > 0) {
        await sleep(RETRY_BASE_DELAY_MS * attempt);
      }

      const requestHeaders = attempt > 0 ? { ...headers, Connection: "close" } : headers;

      try {
        const [status, , data] = await httpProxy(targetUrl, {
          headers: requestHeaders,
          timeout: REQUEST_TIMEOUT_MS,
        });

        if (isAuthStatus(status)) {
          throw createHttpError(`fnOS Music API HTTP error: ${status}`, status, false);
        }

        if (status !== 200) {
          const retryable = isRetryableStatus(status);
          const err = createHttpError(`fnOS Music API HTTP error: ${status}`, status, retryable);
          if (retryable && attempt < MAX_RETRIES) {
            logger.warn("Retrying %s after HTTP %d (attempt %d/%d)", apiPath, status, attempt + 1, MAX_RETRIES + 1);
            continue;
          }
          throw err;
        }

        let json;
        try {
          json = JSON.parse(Buffer.from(data).toString());
        } catch (parseErr) {
          if (attempt < MAX_RETRIES) {
            logger.warn(
              "Retrying %s after malformed JSON response (attempt %d/%d)",
              apiPath,
              attempt + 1,
              MAX_RETRIES + 1,
            );
            continue;
          }
          throw createHttpError(parseErr.message || "Invalid JSON from fnOS Music API", 500, true);
        }

        if (json.code !== 0) {
          throw createHttpError(json.msg || `fnOS Music API returned code ${json.code}`, 200, false);
        }

        return json.data;
      } catch (err) {
        if (isAuthStatus(err?.status) || err?.retryable === false || attempt >= MAX_RETRIES) {
          throw err;
        }
        logger.warn("Retrying %s after request error: %s", apiPath, err.message);
      }
    }

    throw new Error(`Failed to fetch ${apiPath}`);
  }

  async function fetchStat(endpoint) {
    try {
      const value = await fetchEndpoint(`${baseApiUrl}/${endpoint}`);
      return { status: "fulfilled", value };
    } catch (reason) {
      return { status: "rejected", reason };
    }
  }

  async function loadStats() {
    const freshStats = cache.get(`${cacheBaseKey}:stats:fresh`);
    if (freshStats) {
      return freshStats;
    }

    if (inFlightStats.has(cacheBaseKey)) {
      return inFlightStats.get(cacheBaseKey);
    }

    const statsPromise = (async () => {
      const tracksResult = await fetchStat("track/list?page=1&pageSize=1");
      if (tracksResult.status === "rejected" && isAuthStatus(tracksResult.reason?.status)) {
        clearWidgetCache(cacheBaseKey);
        throw tracksResult.reason;
      }

      const albumsResult = await fetchStat("album/list?page=1&pageSize=1");
      if (albumsResult.status === "rejected" && isAuthStatus(albumsResult.reason?.status)) {
        clearWidgetCache(cacheBaseKey);
        throw albumsResult.reason;
      }

      const artistsResult = await fetchStat("artist/list?page=1&pageSize=1");
      if (artistsResult.status === "rejected" && isAuthStatus(artistsResult.reason?.status)) {
        clearWidgetCache(cacheBaseKey);
        throw artistsResult.reason;
      }

      const results = [tracksResult, albumsResult, artistsResult];

      const staleStats = cache.get(`${cacheBaseKey}:stats:stale`);
      const failCount = results.filter((r) => r.status === "rejected").length;

      if (failCount === 3) {
        if (staleStats) {
          logger.warn("Using cached stale stats for '%s' after all stats requests failed", service);
          return staleStats;
        }
        throw tracksResult.reason || new Error("Failed to load fnOS Music stats");
      }

      const stats = {
        songs: tracksResult.status === "fulfilled" ? (tracksResult.value?.total ?? null) : (staleStats?.songs ?? null),
        albums:
          albumsResult.status === "fulfilled" ? (albumsResult.value?.total ?? null) : (staleStats?.albums ?? null),
        artists:
          artistsResult.status === "fulfilled" ? (artistsResult.value?.total ?? null) : (staleStats?.artists ?? null),
      };

      if (failCount === 0) {
        putCache(`${cacheBaseKey}:stats:fresh`, stats, STATS_FRESH_TTL_MS);
      } else {
        logger.warn("Partial stats failure (%d/3) for '%s', using stale fallback", failCount, service);
      }

      putCache(`${cacheBaseKey}:stats:stale`, stats, STATS_STALE_TTL_MS);
      return stats;
    })().finally(() => {
      inFlightStats.delete(cacheBaseKey);
    });

    inFlightStats.set(cacheBaseKey, statsPromise);
    return statsPromise;
  }

  async function fetchNowPlayingHelper() {
    if (!helperUrl) return null;
    try {
      const [status, , data] = await httpProxy(new URL(helperUrl), { timeout: HELPER_TIMEOUT_MS });
      if (status !== 200) return null;
      const json = JSON.parse(Buffer.from(data).toString());
      return json.code === 0 ? json.data : null;
    } catch {
      return null;
    }
  }

  async function loadPlayHistory() {
    const freshHistory = cache.get(`${cacheBaseKey}:history:fresh`);
    if (freshHistory !== null) {
      return freshHistory.value;
    }

    try {
      const historyData = await fetchEndpoint(`${baseApiUrl}/play-history/list?page=1&pageSize=1`);
      let formatted = null;
      if (historyData?.list?.length > 0) {
        const item = historyData.list[0];
        const artistName = Array.isArray(item.artists)
          ? item.artists
              .map((a) => a.name)
              .filter(Boolean)
              .join(", ")
          : item.artist?.name || "";

        formatted = {
          title: item.title || "",
          artist: artistName,
          album: item.album?.name || "",
          duration: item.duration || 0,
        };
      }

      putCache(`${cacheBaseKey}:history:fresh`, { value: formatted }, PLAY_HISTORY_FRESH_TTL_MS);
      putCache(`${cacheBaseKey}:history:stale`, { value: formatted }, PLAY_HISTORY_STALE_TTL_MS);
      return formatted;
    } catch (err) {
      if (isAuthStatus(err?.status)) {
        clearWidgetCache(cacheBaseKey);
        throw err;
      }
      const staleHistory = cache.get(`${cacheBaseKey}:history:stale`);
      if (staleHistory !== null) {
        logger.warn("Using cached stale play-history for '%s' after upstream error", service);
        return staleHistory.value;
      }
      logger.warn("Play-history unavailable for '%s': %s", service, err.message);
      return null;
    }
  }

  try {
    const helperData = await fetchNowPlayingHelper();
    const stats = await loadStats();

    let nowPlaying = null;
    if (helperData) {
      if (helperData.isPlaying) {
        nowPlaying = {
          title: helperData.title || "",
          artist: helperData.artist || "",
          album: helperData.album || "",
          duration: helperData.duration || 0,
        };
      } else {
        // 播放已结束，自动隐藏播放条
        nowPlaying = null;
      }
    } else {
      nowPlaying = await loadPlayHistory();
    }

    return res.status(200).json({ stats, nowPlaying });
  } catch (e) {
    if (e) logger.error(e);
    return res.status(500).json({ error: { message: e.message } });
  }
}
