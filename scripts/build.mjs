import { createHash } from 'node:crypto';
import { copyFile, cp, mkdir, mkdtemp, readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const project = fileURLToPath(new URL('../', import.meta.url));
const slug = /^[a-zA-Z0-9_-][a-zA-Z0-9._-]*$/;
const text = value => typeof value === 'string' && value.trim() !== '';
const list = value => Array.isArray(value) && value.every(text);

function validate({ generated_at, packages }) {
  if (!text(generated_at) || !Number.isFinite(Date.parse(generated_at))) {
    throw new Error('Invalid catalog date');
  }
  if (!Array.isArray(packages) || !packages.length) throw new Error('Empty package catalog');
  const ids = new Set();
  for (const item of packages) {
    const { id, name, description, repo, path, stars, official, versions } = item;
    if (!text(id) || !slug.test(id) || ids.has(id.toLowerCase())) {
      throw new Error(`Unsafe or duplicate package ID: ${id}`);
    }
    ids.add(id.toLowerCase());
    if (!text(name) || typeof description !== 'string' ||
        !text(repo) || repo.split('/').length !== 2 || !repo.split('/').every(part => slug.test(part)) ||
        typeof path !== 'string' || (path && !path.split('/').every(part => slug.test(part))) ||
        !Number.isSafeInteger(stars) || stars < 0 || typeof official !== 'boolean' ||
        !Array.isArray(versions) || !versions.length) {
      throw new Error(`Invalid package: ${id}`);
    }
    const tags = new Set();
    for (const { tag, sha, dependencies, capabilities } of versions) {
      if (!text(tag) || tags.has(tag) || !text(sha) || !/^[0-9a-f]{40}$/i.test(sha) ||
          !list(dependencies) || !list(capabilities)) {
        throw new Error(`Invalid version: ${id}@${tag}`);
      }
      tags.add(tag);
    }
  }
}

async function generate(root, output, catalog) {
  const { generated_at, packages } = catalog;
  const snapshot_id = createHash('sha256').update(JSON.stringify(catalog)).digest('hex');
  const meta = { schema_version: 1, snapshot_id, generated_at };
  const api = join(output, 'api/v1');
  const json = (file, body) => writeFile(join(api, file), JSON.stringify({ ...meta, ...body }) + '\n');

  await cp(join(root, 'web'), output, { recursive: true });
  if (!(await stat(join(output, 'index.html'))).isFile()) throw new Error('Missing site entry');
  for (const file of ['skills/blood-bank/SKILL.md', 'mcp/server.mjs']) {
    await mkdir(dirname(join(output, file)), { recursive: true });
    await copyFile(join(root, file), join(output, file));
  }
  await copyFile(join(output, 'skills/blood-bank/SKILL.md'), join(output, 'SKILL.md'));
  // Cloudflare static hosting reads this file when deploying the directory.
  await writeFile(join(output, '_headers'), '/api/v1/*\n  Access-Control-Allow-Origin: *\n');
  await mkdir(join(api, 'packages'), { recursive: true });
  await mkdir(join(api, 'versions'), { recursive: true });
  await json('index.json', { packages });
  for (const item of packages) {
    await json(`packages/${item.id}.json`, { package: item });
    await json(`versions/${item.id}.json`, { id: item.id, versions: item.versions });
  }
  return { ...meta, count: packages.length };
}

export async function build(root = project) {
  const catalog = JSON.parse(await readFile(join(root, 'data/catalog.json'), 'utf8'));
  validate(catalog);

  // Only swap out the current site after every input and generated file succeeds.
  const stage = await mkdtemp(join(root, '.dist-'));
  const next = join(stage, 'next');
  const previous = join(stage, 'previous');
  const dist = join(root, 'dist');
  let moved = false;
  try {
    const summary = await generate(root, next, catalog);
    try {
      await rename(dist, previous);
      moved = true;
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }
    await rename(next, dist);
    moved = false;
    return summary;
  } finally {
    if (moved) await rename(previous, dist);
    await rm(stage, { recursive: true, force: true });
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const summary = await build();
  console.log(`Built ${summary.count} packages in dist/ (${summary.snapshot_id.slice(0, 12)})`);
}
