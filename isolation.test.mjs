import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import test from "node:test";
test("workspace policies", async (t) => {
  const pg = new PGlite();
  const sql = async (q) => (await pg.query(q)).rows;
  const id = (n) => "00000000-0000-4000-8000-00000000000" + n;
  const user = async (n) =>
    pg.exec(
      "set role authenticated; set request.jwt.claim.sub='" + id(n) + "'",
    );
  try {
    await pg.exec(`create role anon;create role authenticated;create role service_role;
create schema auth; grant usage on schema auth to authenticated;
create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz);
create function auth.uid() returns uuid language sql stable as $$select current_setting('request.jwt.claim.sub',true)::uuid$$;
insert into auth.users values ('${id(1)}','a@example.org',now()),('${id(2)}','b@example.org',now()),('${id(3)}','c@example.org',now());`);
    for (let name of ["migration.sql", "phase2.sql","phase2_hardening.sql"])
      await pg.exec(readFileSync(name, "utf8"));
    const write = (n) =>
      sql(
        `select replace_report('${id(n)}','[{"id":"same","day":"2026-03-01","spend":${n}}]','INR')`,
      );
    const read = () =>
      sql("select metrics->>'spend' as s from daily_ad_insights order by s");
    for (let n of [1, 2]) {
      await user(n);
      await sql(
        `insert into workspaces(id,name) values('${id(n)}','Same name')`,
      );
      await write(n);
    }
    await t.test(
      "report RPC hides foreign rows and rolls back invalid replacements",
      async () => {
        assert.deepEqual(await sql(`select read_report('${id(1)}') as data`), [
          { data: [] },
        ]);
        await assert.rejects(
          sql(`select replace_report('${id(2)}','[{"day":"bad"}]','USD')`),
          /date/,
        );
        assert.equal(
          (await sql(`select read_report('${id(2)}') as data`))[0].data[0]
            .spend,
          2,
        );
      },
    );
    await t.test(
      "other owner cannot read or change workspace or report",
      async () => {
        assert.deepEqual(await read(), [{ s: "2" }]);
        assert.equal((await sql("select * from workspaces")).length, 1);
        assert.deepEqual(
          await sql(
            `delete from daily_ad_insights where workspace_id='${id(1)}' returning ad`,
          ),
          [],
        );
        await assert.rejects(write(1), /No write access/);
        await assert.rejects(
          sql(
            `insert into workspace_members values('${id(1)}','${id(2)}','Admin')`,
          ),
          /row-level/,
        );
        await assert.rejects(
          sql("select * from meta_connections"),
          /permission denied/,
        );
      },
    );
    await user(1);
    let [{ id: code }] = await sql(
      `insert into workspace_invites(workspace_id,email,role)values('${id(1)}','b@example.org','Client Viewer') returning id`,
    );
    let accept = () => sql(`select accept_workspace_invite('${code}')`);
    await t.test("invite requires correct email and works once", async () => {
      await user(3);
      await assert.rejects(accept(), /Invalid/);
      await user(2);
      await accept();
      await assert.rejects(accept(), /Invalid/);
    });
    await t.test(
      "viewer can read but cannot write or promote self",
      async () => {
        assert.equal((await read()).length, 2);
        await assert.rejects(write(1), /No write access/);
        assert.deepEqual(
          await sql("update workspace_members set role='Admin' returning role"),
          [],
        );
        assert.deepEqual(
          await sql(
            `update workspaces set name='Other' where id='${id(1)}' returning name`,
          ),
          [],
        );
        assert.deepEqual(
          await sql(
            `update daily_ad_insights set metrics='{}' where workspace_id='${id(1)}' returning ad`,
          ),
          [],
        );
      },
    );
    await t.test("editor writes and revocation removes access", async () => {
      await user(1);
      await sql("update workspace_members set role='Performance Marketer'");
      await user(2);
      await write(1);
      await user(1);
      await sql("delete from workspace_members");
      await user(2);
      assert.deepEqual(await read(), [{ s: "2" }]);
      await assert.rejects(write(1), /No write access/);
    });
    await t.test("anonymous denied", async () => {
      await pg.exec("set role anon");
      await assert.rejects(read(), /permission denied/);
    });
  } finally {
    await pg.close();
  }
});

