import { PGlite } from "@electric-sql/pglite";
import { readdir, readFile } from "fs/promises";
import path from "path";

async function main() {
  const db = new PGlite();
  const dir = path.join(process.cwd(), "migrations");
  const files = (await readdir(dir)).filter((f) => f.endsWith(".sql")).sort();
  for (const file of files) {
    process.stdout.write(`Applying ${file}... `);
    try {
      await db.exec(await readFile(path.join(dir, file), "utf8"));
      console.log("ok");
    } catch (e) {
      console.log("FAIL");
      console.error(e);
      process.exit(1);
    }
  }
  const tables = await db.query<{ tablename: string }>(
    `select tablename from pg_tables where schemaname='public' and tablename like 'portal%' order by 1`,
  );
  console.log(
    "portal tables:",
    tables.rows.map((r) => r.tablename).join(", "),
  );
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
