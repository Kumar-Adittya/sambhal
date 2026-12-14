import { sql } from "@/lib/db";

let ready: Promise<void> | null = null;

async function safeSql(statement: string) {
  try {
    await sql(statement);
  } catch {
    /* constraint may already match; columns may already exist */
  }
}

/** Idempotent DDL for agent role + bot working hours (PGlite / unmigrated Postgres). */
export async function ensureTeamAndBotHoursSchema() {
  if (!ready) {
    ready = (async () => {
      // Drop known role checks so we can re-add an expanded allow-list including `agent`.
      await safeSql(`alter table portal_users drop constraint if exists portal_users_role_check`);
      await safeSql(`alter table portal_users drop constraint if exists portal_users_role_check1`);
      try {
        const rows = await sql<{ conname: string }>(
          `select con.conname as conname
           from pg_constraint con
           join pg_class rel on rel.oid = con.conrelid
           where rel.relname = 'portal_users' and con.contype = 'c'`,
        );
        for (const row of rows) {
          if (/role/i.test(row.conname) || /account_role/i.test(row.conname)) {
            await safeSql(`alter table portal_users drop constraint if exists ${row.conname}`);
          }
        }
      } catch {
        /* pg_catalog may be unavailable on some stores */
      }

      await safeSql(`
        alter table portal_users
          add constraint portal_users_role_check
          check (role in ('dealer_admin', 'super_admin', 'agent'))
      `);
      await safeSql(`
        alter table portal_users
          add constraint portal_users_account_role_chk check (
            (role = 'super_admin' and account_id is null)
            or (role in ('dealer_admin', 'agent') and account_id is not null)
          )
      `);

      await safeSql(`
        alter table agent_routing_config
          add column if not exists timezone text not null default 'Asia/Kolkata'
      `);
      await safeSql(`
        alter table agent_routing_config
          add column if not exists working_hours_enabled boolean not null default false
      `);
      await safeSql(`
        alter table agent_routing_config
          add column if not exists working_hours jsonb not null default '{"start":"09:00","end":"19:00","days":[1,2,3,4,5,6]}'::jsonb
      `);
      await safeSql(`
        alter table agent_routing_config
          add column if not exists outside_hours_message text
      `);
    })().catch((err) => {
      ready = null;
      throw err;
    });
  }
  await ready;
}
