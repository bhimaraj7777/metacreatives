import Meta from "./meta";
import { useEffect, useState } from "react";
import { db } from "./cloud";
const roles = ["Client Viewer", "Analyst", "Performance Marketer", "Admin"];
async function check(p) {
  const { data, error } = await p;
  if (error) throw error;
  return data;
}
export default function Gate({ Dashboard }) {
  const [user, set] = useState(undefined),
    [recover, R] = useState(false),
    [demo, D] = useState(false);
  useEffect(() => {
    if (!db) return;
    let { data } = db.auth.onAuthStateChange((event, s) => {
      if (event === "PASSWORD_RECOVERY") R(true);
      if (!s) {
        R(false);
        D(false);
      }
      set(s?.user || null);
    });
    return () => data.subscription.unsubscribe();
  }, []);
  if (!db) return <Dashboard />;
  if (user === undefined) return <p>Checking session…</p>;
  if (!user && demo)
    return (
      <Dashboard workspace={{ name: "Demo session", leave: () => D(false) }} />
    );
  if (!user || recover)
    return (
      <Login recovery={recover} done={() => R(false)} demo={() => D(true)} />
    );
  return <Manager key={user.id} user={user} Dashboard={Dashboard} />;
}
function Login({ recovery, done, demo }) {
  const [mode, M] = useState("Sign in"),
    [msg, S] = useState(""),
    [canResend, resend] = useState(false),
    [busy, B] = useState(false);
  useEffect(() => {
    const params = new URLSearchParams(location.hash.slice(1));
    if (!params.has("error") && !params.has("error_code")) return;
    history.replaceState(
      history.state,
      "",
      location.pathname + location.search,
    );
    S(
      "This link is invalid or expired. Request a new confirmation email or use Forgot password.",
    );
    resend(true);
  }, []);
  async function submit(e) {
    e.preventDefault();
    B(true);
    S("");
    let f = new FormData(e.currentTarget),
      email = f.get("email")?.trim(),
      password = f.get("password");
    try {
      if (e.nativeEvent.submitter?.value === "resend") {
        const input = e.currentTarget.elements.namedItem("email");
        if (!input.reportValidity()) return;
        await check(
          db.auth.resend({
            type: "signup",
            email,
            options: { emailRedirectTo: location.origin },
          }),
        );
        S(
          "If your account needs confirmation, check your inbox for the new link.",
        );
      } else if (recovery) {
        await check(db.auth.updateUser({ password }));
        done();
      } else if (mode === "Sign in")
        await check(db.auth.signInWithPassword({ email, password }));
      else if (mode === "Sign up") {
        await check(
          db.auth.signUp({
            email,
            password,
            options: { emailRedirectTo: location.origin },
          }),
        );
        S("Check your email to confirm your account.");
        resend(true);
      } else {
        await check(
          db.auth.resetPasswordForEmail(email, { redirectTo: location.origin }),
        );
        S("Check your email for a password reset link.");
      }
    } catch (err) {
      if (err.code === "email_not_confirmed") resend(true);
      S(err.message);
    } finally {
      B(false);
    }
  }
  return (
    <div className="portal">
      <section>
        <small>META CREATIVE SCORE</small>
        <h1>{recovery ? "Set new password" : mode}</h1>
        <form onSubmit={submit}>
          {!recovery && (
            <label>
              Email
              <input required type="email" name="email" autoComplete="email" />
            </label>
          )}
          {(recovery || mode !== "Forgot password") && (
            <label>
              Password
              <input
                name="password"
                type="password"
                required
                minLength={8}
                autoComplete={
                  mode === "Sign in" && !recovery
                    ? "current-password"
                    : "new-password"
                }
              />
            </label>
          )}
          <button type="submit" className="primary" disabled={busy}>
            {recovery ? "Update password" : mode}
          </button>
          {canResend && !recovery && mode !== "Forgot password" && (
            <button type="submit" value="resend" formNoValidate disabled={busy}>
              Resend confirmation email
            </button>
          )}
        </form>
        {!recovery && (
          <>
            {process.env.NEXT_PUBLIC_GOOGLE_ENABLED === "true" && (
              <button
                onClick={async () => {
                  try {
                    await check(
                      db.auth.signInWithOAuth({
                        provider: "google",
                        options: { redirectTo: location.origin },
                      }),
                    );
                  } catch (e) {
                    S(e.message);
                  }
                }}
              >
                Continue with Google
              </button>
            )}
            {["Sign in", "Sign up", "Forgot password"]
              .filter((x) => x !== mode)
              .map((x) => (
                <button
                  key={x}
                  onClick={() => {
                    M(x);
                    S("");
                  }}
                >
                  {x}
                </button>
              ))}
            <button onClick={demo}>Explore demo</button>
          </>
        )}
        <p role="status">{msg}</p>
      </section>
    </div>
  );
}
function Manager({ user, Dashboard }) {
  const [meta, MetaWorkspace] = useState(null);
  const [list, L] = useState([]),
    [active, A] = useState(null),
    [msg, S] = useState(""),
    [busy, B] = useState(false),
    [team, T] = useState(null);
  async function refresh() {
    L(
      await check(
        db.from("workspaces").select("id,name,owner_id").order("name"),
      ),
    );
  }
  async function run(fn) {
    B(true);
    S("");
    try {
      await fn();
    } catch (e) {
      S(e.message);
    } finally {
      B(false);
    }
  }
  useEffect(() => {
    run(refresh);
  }, []);
  async function manage(w) {
    T(null);
    let members = await check(
      db.from("workspace_members").select("*").eq("workspace_id", w.id),
    );
    let invites = await check(
      db.from("workspace_invites").select("*").eq("workspace_id", w.id),
    );
    T({ w, members, invites });
  }
  async function open(w, source) {
    let role =
      w.owner_id === user.id
        ? "Owner"
        : (
            await check(
              db
                .from("workspace_members")
                .select("role")
                .eq("workspace_id", w.id)
                .eq("user_id", user.id)
                .single(),
            )
          ).role;
    let rows = source
      ? await check(db.rpc("meta_report", { w: w.id, a: source.account }))
      : await check(db.rpc("read_report", { w: w.id }));
    if (source && !rows.length)
      throw Error(
        "No ad delivery returned yet. Try syncing this account again.",
      );
    if (rows.length && new Set(rows.map((x) => x.currency)).size !== 1)
      throw Error("Mixed currencies in this workspace");
    A({
      ...w,
      role,
      source,
      rows,
      leave: () => {
        A(null);
        T(null);
        run(refresh);
      },
      save: async (payload, unit) => {
        if (!["Owner", "Admin", "Performance Marketer"].includes(role))
          throw Error("Read-only workspace");
        await check(db.rpc("replace_report", { w: w.id, payload, unit }));
      },
    });
  }
  useEffect(() => {
    if (!active) return;
    let disposed = false;
    async function verify() {
      try {
        await check(
          db.from("workspaces").select("id").eq("id", active.id).single(),
        );
        if (active.role !== "Owner")
          await check(
            db
              .from("workspace_members")
              .select("role")
              .eq("workspace_id", active.id)
              .eq("user_id", user.id)
              .eq("role", active.role)
              .single(),
          );
      } catch {
        if (!disposed) {
          A(null);
          L([]);
          T(null);
          S("Access changed or connection lost. Refresh workspaces.");
        }
      }
    }
    let id = setInterval(verify, 30000);
    window.addEventListener("focus", verify);
    return () => {
      disposed = true;
      clearInterval(id);
      window.removeEventListener("focus", verify);
    };
  }, [active]);
  if (active) return <Dashboard key={active.id} workspace={active} />;
  function form(label, field, fn, invite = false) {
    return (
      <form
        className="row"
        onSubmit={(e) => {
          e.preventDefault();
          const el = e.currentTarget,
            f = new FormData(el);
          run(async () => {
            await fn(f.get("value").trim(), f.get("role"));
            el.reset();
            await refresh();
          });
        }}
      >
        <input
          required
          type={invite ? "email" : "text"}
          name="value"
          placeholder={field}
          aria-label={field}
          maxLength={invite ? 254 : 100}
        />
        {invite && (
          <select aria-label="Access level" name="role">
            {roles.map((r) => (
              <option key={r}>{r}</option>
            ))}
          </select>
        )}
        <button className="primary">{label}</button>
      </form>
    );
  }
  return (
    <div className="portal wide">
      <section>
        <div className="row">
          <h1 className="grow">Workspaces</h1>
          <button onClick={() => run(refresh)}>Refresh</button>
          <button
            onClick={() =>
              run(() => check(db.auth.signOut({ scope: "local" })))
            }
          >
            Sign out
          </button>
        </div>
        <p>{user.email}</p>
        <fieldset disabled={busy}>
          {list.map((w) => (
            <div className="row" key={w.id}>
              <b className="grow">
                {w.name} · {w.id.slice(0, 8)}
              </b>
              <button onClick={() => run(() => open(w))}>Open</button>
              <button
                onClick={() => MetaWorkspace(meta?.id === w.id ? null : w)}
              >
                Meta Ads
              </button>
              {w.owner_id === user.id && (
                <button onClick={() => run(() => manage(w))}>Manage</button>
              )}
            </div>
          ))}
          {meta && list.some((w) => w.id === meta.id) && (
            <Meta
              key={meta.id}
              workspace={meta}
              owner={meta.owner_id === user.id}
              view={(a) => run(() => open(meta, a))}
            />
          )}{" "}
          {form("Create workspace", "Workspace name", (name) =>
            check(db.from("workspaces").insert({ name })),
          )}
          {form("Join workspace", "Invitation code", (code) =>
            check(db.rpc("accept_workspace_invite", { code })),
          )}
          {team && (
            <section>
              <h2>Manage {team.w.name}</h2>
              <p>
                Admins can edit branding and data. Performance Marketers can
                import reports. Analysts and Client Viewers have read access.
                Only you can change members, billing and delivery.
              </p>
              {form("Rename", "New workspace name", async (name) => {
                await check(
                  db.from("workspaces").update({ name }).eq("id", team.w.id),
                );
                T(null);
              })}
              {form(
                "Create invitation",
                "Member email",
                async (email, role) => {
                  await check(
                    db.from("workspace_invites").insert({
                      workspace_id: team.w.id,
                      email: email.toLowerCase(),
                      role,
                    }),
                  );
                  await manage(team.w);
                },
                true,
              )}
              <p>
                Share the code privately with the invited email owner. Codes
                expire after seven days. No email is sent.
              </p>
              {team.invites.map((i) => (
                <div className="row" key={i.id}>
                  {i.email} · {i.role}
                  <code>{i.id}</code>
                  <button
                    onClick={() =>
                      run(async () => {
                        await check(
                          db.from("workspace_invites").delete().eq("id", i.id),
                        );
                        await manage(team.w);
                      })
                    }
                  >
                    Cancel invitation
                  </button>
                </div>
              ))}
              {team.members.map((m) => (
                <div className="row" key={m.user_id}>
                  <code>{m.user_id}</code>
                  <select
                    aria-label="Member role"
                    value={m.role}
                    onChange={(e) =>
                      run(async () => {
                        await check(
                          db
                            .from("workspace_members")
                            .update({ role: e.target.value })
                            .eq("workspace_id", team.w.id)
                            .eq("user_id", m.user_id),
                        );
                        await manage(team.w);
                      })
                    }
                  >
                    {roles.map((r) => (
                      <option key={r}>{r}</option>
                    ))}
                  </select>
                  <button
                    onClick={() =>
                      run(async () => {
                        await check(
                          db
                            .from("workspace_members")
                            .delete()
                            .eq("workspace_id", team.w.id)
                            .eq("user_id", m.user_id),
                        );
                        await manage(team.w);
                      })
                    }
                  >
                    Remove
                  </button>
                </div>
              ))}
              <button
                onClick={() => {
                  if (
                    confirm(
                      "Permanently delete " +
                        team.w.name +
                        " and its reports, members and invitations?",
                    )
                  )
                    run(async () => {
                      await check(
                        db.from("workspaces").delete().eq("id", team.w.id),
                      );
                      T(null);
                      await refresh();
                    });
                }}
              >
                Delete workspace
              </button>
            </section>
          )}
        </fieldset>
        <p role="status">{busy ? "Loading…" : msg}</p>
      </section>
    </div>
  );
}
