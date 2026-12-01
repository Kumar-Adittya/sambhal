import { ensureSeeded, sqlOne } from "../src/lib/db";

async function main() {
  await ensureSeeded();
  const accounts = await sqlOne<{ c: number }>("select count(*)::int as c from accounts");
  const users = await sqlOne<{ c: number }>("select count(*)::int as c from portal_users");
  const mig = await sqlOne<{ c: number }>(
    "select count(*)::int as c from schema_migrations where name=$1",
    ["015_phase9_manual_subscriptions.sql"],
  );
  console.log(
    JSON.stringify(
      { accounts: accounts?.c, users: users?.c, migration015: mig?.c },
      null,
      2,
    ),
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
