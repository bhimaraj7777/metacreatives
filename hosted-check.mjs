import { createClient } from "@supabase/supabase-js";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
const env = process.env;
const client = () =>
  createClient(
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    },
  );
async function check(response) {
  const { data, error } = await response;
  if (error) throw error;
  return data;
}
const a = client(),
  b = client();
const id = randomUUID();
let created = false;
async function signIn(c, n) {
  return (
    await check(
      c.auth.signInWithPassword({
        email: env["TEST_EMAIL_" + n],
        password: env["TEST_PASSWORD_" + n],
      }),
    )
  ).user;
}
try {
  const owner = await signIn(a, 1),
    other = await signIn(b, 2);
  assert.notEqual(owner.id, other.id);
  await check(
    a.from("workspaces").insert({ id, name: "Isolation check " + id }),
  );
  created = true;
  const params = {
    w: id,
    unit: "INR",
    payload: [{ id: "synthetic", day: "2026-01-01", spend: 25 }],
  };
  await check(a.rpc("replace_report", params));
  const read = (c) => check(c.rpc("read_report", { w: id }));
  assert.equal((await read(a)).length, 1);
  assert.deepEqual(await read(b), []);
  assert.deepEqual(
    await check(b.from("workspaces").select("id").eq("id", id)),
    [],
  );
  assert.ok((await b.rpc("replace_report", params)).error);
  const invite = await check(
    a
      .from("workspace_invites")
      .insert({
        workspace_id: id,
        email: other.email.toLowerCase(),
        role: "Client Viewer",
      })
      .select("id")
      .single(),
  );
  await check(b.rpc("accept_workspace_invite", { code: invite.id }));
  assert.equal((await read(b)).length, 1);
  assert.ok((await b.rpc("replace_report", params)).error);
  await check(
    a
      .from("workspace_members")
      .delete()
      .eq("workspace_id", id)
      .eq("user_id", other.id),
  );
  assert.deepEqual(await read(b), []);
  console.log("Hosted isolation checks passed");
} finally {
  try {
    if (created)
      await check(
        a.from("workspaces").delete().eq("id", id).select("id").single(),
      );
  } finally {
    await Promise.all([a, b].map((c) => c.auth.signOut({ scope: "local" })));
  }
}
