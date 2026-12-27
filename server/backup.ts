/**
 * Copies the database to data/backups/<name>.db and keeps the ten newest of that kind. The part of
 * the name before the first "-" is the kind. Safe while the app is running.
 *
 *   bun server/backup.ts deploy-20270131-120000
 */
import { backUp } from "./database.ts";

const { DATA_DIR = `${import.meta.dir}/../data` } = process.env;
const name = process.argv[2] ?? "";
if (!/^[a-z]+-[\w-]+$/.test(name)) {
	console.error("usage: bun server/backup.ts <kind>-<time>");
	process.exit(2);
}
process.umask(0o077);
console.log(backUp(`${DATA_DIR}/tala.db`, `${DATA_DIR}/backups`, name, 10));
