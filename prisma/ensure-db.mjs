// Creates the database named in DATABASE_URL if it does not exist yet (local development and CI only).
import pg from "pg";

const url = new URL(process.env.DATABASE_URL);
const name = decodeURIComponent(url.pathname.slice(1));
if (!/^[A-Za-z0-9_]+$/.test(name)) throw new Error(`Refusing to create a database with the unusual name "${name}"`);

// Connect to the maintenance database to be able to run CREATE DATABASE.
const admin = new URL(url);
admin.pathname = "/postgres";
const client = new pg.Client({ connectionString: admin.toString() });
await client.connect();
const exists = await client.query("SELECT 1 FROM pg_database WHERE datname = $1", [name]);
if (exists.rowCount === 0) await client.query(`CREATE DATABASE "${name}"`);
const version = (await client.query("SHOW server_version")).rows[0].server_version;
await client.end();
console.log(`db ready (${name}, PostgreSQL ${version})`);
