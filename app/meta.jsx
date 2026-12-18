import { useState, useEffect } from "react";
import { db } from "./cloud";
export default function Meta({ workspace: w, owner, view }) {
  const [status, set] = useState(null),
    [available, list] = useState([]),
    [msg, say] = useState(""),
    [busy, wait] = useState(false),
    [link, L] = useState("");
  async function call(action, params = {}) {
    const { data, error } = await db.functions.invoke("meta-ads", {
      body: { workspace: w.id, action, ...params },
    });
    if (error) {
      let result = await error.context?.json?.().catch(() => null);
      throw Error(result?.error || "Cannot reach Meta service");
    }
    return data;
  }
  async function refresh() {
    if (owner) set(await call("status"));
    else {
      const { data, error } = await db
        .from("meta_accounts")
        .select("*")
        .eq("workspace_id", w.id);
      if (error) throw error;
      set({ accounts: data });
    }
  }
  useEffect(() => {
    refresh().catch((e) => say(e.message));
  }, [w.id]);
  async function act(action, params = {}) {
    wait(true);
    say("");
    try {
      if (action === "refresh") await refresh();
      else {
        const result = await call(action, params);
        if (action === "connect") {
          L(result);
          say("Continue in a new tab, then paste the confirmation code here.");
        } else if (action === "confirm") {
          L("");
          list([]);
          say(result);
        } else if (action === "accounts") {
          list(result);
          L("");
          say(result.length + " authorized accounts");
        } else {
          say(result);
          if (action === "disconnect") {
            list([]);
            L("");
          }
        }
        await refresh();
      }
    } catch (e) {
      say(e.message);
    } finally {
      wait(false);
    }
  }
  const date = (v) => (v ? new Date(v).toLocaleString() : "—");
  return (
    <section className="metaPanel">
      <div className="row">
        <h2 className="grow">Meta Ads · {w.name}</h2>
        <button onClick={() => act("refresh")}>Refresh status</button>
      </div>
      <p>
        Read-only access. Each account has a separate report visible to
        workspace members. Results are ad totals. Dynamic assets are not scored
        individually.
      </p>
      <fieldset disabled={busy}>
        {owner && status && (
          <>
            {!status.ready ? (
              <p>
                Setup required. Add META_APP_ID and META_APP_SECRET to Supabase
                Edge Function secrets.
              </p>
            ) : (
              <>
                <button className="primary" onClick={() => act("connect")}>
                  {status.connected ? "Reconnect" : "Connect"} Meta
                </button>
                {link && (
                  <a target="_blank" rel="noopener noreferrer" href={link}>
                    {" "}
                    Continue to Facebook ↗
                  </a>
                )}
                {link && (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      act("confirm", {
                        grant: e.currentTarget.elements.grant.value.trim(),
                      });
                    }}
                  >
                    <input
                      name="grant"
                      required
                      autoComplete="off"
                      aria-label="Meta confirmation code"
                      placeholder="Confirmation code"
                    />
                    <button>Confirm connection</button>
                  </form>
                )}
                <button onClick={() => act("accounts")}>
                  Refresh accounts
                </button>
              </>
            )}
            {status.connected && (
              <>
                <button
                  onClick={() =>
                    confirm(
                      "Disconnect your Meta login across all workspaces and pause your schedules? Existing reports will remain.",
                    ) && act("disconnect")
                  }
                >
                  Disconnect
                </button>
                <p>Access expires {date(status.expires)}</p>
              </>
            )}
            {available
              .filter((a) => !status.accounts.some((x) => x.account === a.id))
              .map((a) => (
                <div className="row" key={a.id}>
                  <b className="grow">
                    {a.name} · {a.currency} · {a.id}
                  </b>
                  <button
                    onClick={() =>
                      confirm(
                        "Share this account’s ad-level performance with members of " +
                          w.name +
                          "?",
                      ) && act("select", { account: a.id })
                    }
                  >
                    Add & sync
                  </button>
                </div>
              ))}
          </>
        )}
        <div role="status">{busy ? "Working…" : msg}</div>
        {status?.accounts.map((a) => (
          <section key={a.account}>
            <h3>
              {a.name} · {a.currency}
            </h3>
            <p>
              {a.account} · {a.zone}
            </p>
            <p>
              Last sync {date(a.last_sync)}
              <br />
              Next due {date(a.next_run)}
            </p>
            {a.problem && <p role="alert">{a.problem}</p>}
            <button disabled={!a.last_sync} onClick={() => view(a)}>
              View report
            </button>
            {owner && (
              <>
                <button
                  disabled={!status.connected}
                  onClick={() => act("sync", { account: a.account })}
                >
                  Sync now
                </button>
                <select
                  disabled={!status.connected}
                  aria-label={"Sync frequency for " + a.name}
                  value={a.hours}
                  onChange={(e) =>
                    act("schedule", {
                      account: a.account,
                      hours: Number(e.target.value),
                    })
                  }
                >
                  <option value="0">Manual only</option>
                  <option value="1">Hourly</option>
                  <option value="6">Every 6 hours</option>
                  <option value="24">Daily</option>
                </select>
                <button
                  onClick={() =>
                    confirm(
                      "Delete this account’s synced report from this workspace? No ads will change.",
                    ) && act("remove", { account: a.account })
                  }
                >
                  Remove
                </button>
              </>
            )}
          </section>
        ))}
        {!owner && status && !status.accounts.length && (
          <p>The owner has not linked any accounts yet.</p>
        )}
      </fieldset>
    </section>
  );
}
