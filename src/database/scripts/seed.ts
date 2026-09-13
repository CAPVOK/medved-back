import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import postgres from 'postgres';

/**
 * Прогоняет SQL-файлы из `seeds/` по порядку имени.
 */
async function main(): Promise<void> {
  const databaseUrl = process.env.DATABASE_URL;

  if (!databaseUrl) {
    throw new Error('DATABASE_URL is required to seed the database');
  }

  const sql = postgres(databaseUrl, { max: 1 });
  const seedsDir = path.join(import.meta.dirname, '../seeds');
  const files = (await readdir(seedsDir)).filter((file) =>
    file.endsWith('.sql'),
  );

  for (const file of files.toSorted()) {
    const script = await readFile(path.join(seedsDir, file), 'utf-8');

    console.log(`Applying seed: ${file}`);
    await sql.unsafe(script);
  }

  console.log(`Applied ${files.length} seed file(s).`);

  await sql.end();
}

await main();
