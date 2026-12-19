export const fields =
  "date_start,ad_id,ad_name,campaign_id,campaign_name,adset_id,adset_name,objective,spend,impressions,inline_link_clicks,reach,actions,action_values,video_play_actions,video_thruplay_watched_actions,video_p25_watched_actions,video_p50_watched_actions,video_p75_watched_actions,video_p95_watched_actions,video_p100_watched_actions";
export function windowFor(now, zone, last) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", {
      timeZone: zone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    })
      .formatToParts(now)
      .map((x) => [x.type, x.value]),
  );
  const until = parts.year + "-" + parts.month + "-" + parts.day;
  const days = last
    ? Math.min(
        89,
        Math.max(8, Math.ceil((+now - Date.parse(last)) / 86400000) + 8),
      )
    : 29;
  return {
    since: new Date(Date.parse(until) - days * 86400000)
      .toISOString()
      .slice(0, 10),
    until,
  };
}
export function normalize(r, unit) {
  if (!r.ad_id || !r.date_start) throw Error("Malformed row");
  const action = (k, arr = r.actions) =>
    arr?.find((x) => x.action_type === k)?.value;
  const purchases = action("purchase"),
    revenue = action("purchase", r.action_values);
  const objective =
    {
      OUTCOME_LEADS: "Lead",
      LEAD_GENERATION: "Lead",
      LINK_CLICKS: "Traffic",
      OUTCOME_TRAFFIC: "Traffic",
      VIDEO_VIEWS: "Video",
      OUTCOME_AWARENESS: "Awareness",
      REACH: "Awareness",
      BRAND_AWARENESS: "Awareness",
    }[r.objective] ||
    (["OUTCOME_SALES", "CONVERSIONS", "PRODUCT_CATALOG_SALES"].includes(
      r.objective,
    ) && purchases != null
      ? "Purchase"
      : "Unclassified");
  const row = {
    id: r.ad_id,
    name: r.ad_name || r.ad_id,
    day: r.date_start,
    campaignId: r.campaign_id,
    campaign: r.campaign_name,
    setId: r.adset_id,
    set: r.adset_name,
    objective,
    metaObjective: r.objective,
    currency: unit,
  };
  const n = {
    spend: r.spend,
    impressions: r.impressions,
    clicks: r.inline_link_clicks,
    reach: r.reach,
    purchases,
    revenue,
    leads: action("lead"),
    views: action("landing_page_view"),
    engagements: action("post_engagement"),
    three: action("video_view"),
  };
  for (const [k, f] of Object.entries({
    starts: "play",
    thru: "thruplay_watched",
    quarter: "p25_watched",
    half: "p50_watched",
    p75: "p75_watched",
    p95: "p95_watched",
    end: "p100_watched",
  }))
    n[k] = r["video_" + f + "_actions"]?.find(
      (x) => x.action_type === "video_view",
    )?.value;
  for (const [k, v] of Object.entries(n))
    if (v != null && v !== "" && Number.isFinite(Number(v))) row[k] = Number(v);
  return row;
}
// Enforce the actual grant, including when Login for Business overrides scope.
export async function verifyReadAccess(root, token, secret, send = fetch) {
  const rows = await pages(root, "me/permissions", { fields: "permission,status" }, token, secret, send);
  let read = false;
  for (const row of rows) {
    if (row?.status === "declined" || row?.status === "expired") continue;
    if (row?.status !== "granted" || !["ads_read", "public_profile"].includes(row.permission))
      throw Error("Reconnect Meta");
    if (row.permission === "ads_read") read = true;
  }
  if (!read) throw Error("Reconnect Meta");
}

export async function pages(
  root,
  path,
  params,
  token,
  secret,
  send = fetch,
  wait = (ms) => new Promise((r) => setTimeout(r, ms)),
) {
  const enc = new TextEncoder(),
    key = await crypto.subtle.importKey(
      "raw",
      enc.encode(secret),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["sign"],
    );
  const proof = Array.from(
    new Uint8Array(await crypto.subtle.sign("HMAC", key, enc.encode(token))),
    (b) => b.toString(16).padStart(2, "0"),
  ).join("");
  const out = [],
    seen = new Set();
  let after;
  do {
    let data;
    for (let i = 0; i < 4; i++) {
      const url =
        root +
        path +
        "?" +
        new URLSearchParams({
          ...params,
          appsecret_proof: proof,
          limit: "250",
          ...(after ? { after } : {}),
        });
      let resp;
      try {
        resp = await send(url, {
          headers: { Authorization: "Bearer " + token },
          redirect: "error",
          signal: AbortSignal.timeout(15000),
        });
      } catch {
        if (i === 3) throw Error("Network error");
        await wait(500 * 2 ** i);
        continue;
      }
      const result = await resp.json(),
        code = result.error?.code;
      if (code === 190) throw Error("Reconnect Meta");
      if (resp.ok && Array.isArray(result.data)) {
        data = result;
        break;
      }
      if (
        i === 3 ||
        !(
          resp.status === 429 ||
          resp.status >= 500 ||
          [4, 17, 32, 613, 80000, 80004].includes(code)
        )
      )
        throw Error("Meta request failed");
      await wait(
        Math.min(
          10000,
          Number(resp.headers.get("retry-after")) * 1000 || 500 * 2 ** i,
        ),
      );
    }
    out.push(...data.data);
    if (out.length > 25000) throw Error("Report too large");
    after = data.paging?.next ? data.paging.cursors?.after : null;
    if (data.paging?.next && (!after || seen.has(after)))
      throw Error("Pagination incomplete");
    seen.add(after);
  } while (after);
  return out;
}
