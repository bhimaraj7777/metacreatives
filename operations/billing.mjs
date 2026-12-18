const bytes = new TextEncoder();
export async function signed(body, header, secret, now = Date.now()) {
  if (!secret || !header) return false;
  const parts = header.split(","),
    time = parts.find((x) => x.startsWith("t="))?.slice(2);
  if (!time || !/^\d+$/.test(time) || Math.abs(now / 1000 - Number(time)) > 300)
    return false;
  const key = await crypto.subtle.importKey(
    "raw",
    bytes.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["verify"],
  );
  for (const sig of parts.filter((x) => /^v1=[a-f0-9]{64}$/.test(x))) {
    if (
      await crypto.subtle.verify(
        "HMAC",
        key,
        Uint8Array.from(sig.slice(3).match(/../g), (v) => parseInt(v, 16)),
        bytes.encode(time + "." + body),
      )
    )
      return true;
  }
  return false;
}
export function entitlement(sub, prices) {
  const item = sub.items?.data?.[0]?.price?.id;
  const tier = Object.keys(prices).find((k) => prices[k] && prices[k] === item);
  if (!tier || sub.items.data.length !== 1) throw Error("Unknown price");
  return {
    subscription: sub.id,
    state: sub.status,
    tier: ["active", "trialing"].includes(sub.status) ? tier : "Free",
  };
}
export function billingReady(env) {
  return !!(
    env("STRIPE_SECRET_KEY") &&
    env("STRIPE_WEBHOOK_SECRET") &&
    env("STRIPE_PRICE_PRO") &&
    env("STRIPE_PRICE_AGENCY") &&
    env("STRIPE_PRICE_PRO") !== env("STRIPE_PRICE_AGENCY") &&
    /^https:\/\/[^/?#]+\/?$/.test(env("APP_URL"))
  );
}
export function validRecipient(v) {
  return (
    typeof v === "string" &&
    v.length <= 254 &&
    /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(v)
  );
}
