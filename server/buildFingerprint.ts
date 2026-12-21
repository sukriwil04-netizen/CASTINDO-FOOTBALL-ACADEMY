import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export interface SourceSnapshot {
  fingerprint: string;
  latestModifiedAt: string;
}

const CACHE_TTL_MS = 1500;
const snapshotCache = new Map<string, { at: number; value: SourceSnapshot }>();

function collectFiles(targetPath: string, out: string[]): void {
  if (!fs.existsSync(targetPath)) return;
  let stat: fs.Stats;
  try {
    stat = fs.statSync(targetPath);
  } catch {
    return;
  }

  if (stat.isFile()) {
    out.push(targetPath);
    return;
  }

  if (!stat.isDirectory()) return;

  let entries: fs.Dirent[];
  try {
    entries = fs.readdirSync(targetPath, { withFileTypes: true });
  } catch {
    return;
  }

  for (const entry of entries) {
    if (
      entry.name === 'node_modules' ||
      entry.name === 'dist' ||
      entry.name === '.git' ||
      entry.name === 'data'
    ) {
      continue;
    }
    const full = path.join(targetPath, entry.name);
    if (entry.isDirectory()) {
      collectFiles(full, out);
    } else if (entry.isFile()) {
      out.push(full);
    }
  }
}

export function computeSourceSnapshot(
  baseDir: string = process.cwd(),
  options: { useCache?: boolean } = {}
): SourceSnapshot {
  const resolvedBase = path.resolve(baseDir);
  const useCache = options.useCache !== false;
  const now = Date.now();

  if (useCache) {
    const cached = snapshotCache.get(resolvedBase);
    if (cached && now - cached.at < CACHE_TTL_MS) {
      return cached.value;
    }
  }

  const targets = [
    path.join(resolvedBase, 'package.json'),
    path.join(resolvedBase, 'index.html'),
    path.join(resolvedBase, 'vite.config.ts'),
    path.join(resolvedBase, 'server.ts'),
    path.join(resolvedBase, 'src'),
    path.join(resolvedBase, 'server'),
  ];

  const files: string[] = [];
  for (const target of targets) {
    collectFiles(target, files);
  }

  files.sort();

  const hash = crypto.createHash('sha256');
  let latestMtimeMs = 0;

  for (const file of files) {
    try {
      const stat = fs.statSync(file);
      const rel = path.relative(resolvedBase, file).replace(/\\/g, '/');
      const content = fs.readFileSync(file);
      hash.update(`${rel}:${content.byteLength}\n`);
      hash.update(content);
      hash.update('\n');
      if (stat.mtimeMs > latestMtimeMs) {
        latestMtimeMs = stat.mtimeMs;
      }
    } catch {
      // skip transient files
    }
  }

  const value: SourceSnapshot = {
    fingerprint: hash.digest('hex').slice(0, 12),
    latestModifiedAt:
      latestMtimeMs > 0 ? new Date(Math.floor(latestMtimeMs)).toISOString() : new Date().toISOString(),
  };

  if (useCache) {
    snapshotCache.set(resolvedBase, { at: now, value });
  }

  return value;
}
