#!/usr/bin/env node
/**
 * BeeTree PR evidence runner.
 *
 * Produces a reproducible Markdown packet comparing a PR (or branch) against its base.
 * It does not approve, request changes, or post anything to GitHub.
 *
 * Usage:
 *   node scripts/pr-evidence.mjs 88
 *   node scripts/pr-evidence.mjs eval/frame-triage-analyzer-audit --base main
 *   node scripts/pr-evidence.mjs 88 --smoke
 *
 * Output:
 *   test-results/pr-evidence/<id>-<timestamp>/report.md
 *   test-results/pr-evidence/<id>-<timestamp>/logs/*.log
 *
 * The runner uses temporary git worktrees under ~/.hermes/cache/scratch. It never
 * modifies the current checkout. It does not post to GitHub.
 */

import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import process from 'node:process';

const repoRoot = execFileSync('git', ['rev-parse', '--show-toplevel'], { encoding: 'utf8' }).trim();
const scratchRoot = path.join(os.homedir(), '.hermes', 'cache', 'scratch', 'beetree-pr-evidence');

const SECRET_PATTERNS = [
  /((?:token|secret|password|api[_-]?key|authorization)[\w.-]*\s*[:=]\s*)\S+/gi,
  /(Bearer\s+)[A-Za-z0-9._~+/=-]+/gi,
  /(gh[pousr]_[A-Za-z0-9_]{20,})/g,
  /(github_pat_[A-Za-z0-9_]+)/g,
];

function usage(code = 0) {
  console.log(`Usage: node scripts/pr-evidence.mjs <pr-number|branch> [--base main] [--smoke] [--keep-worktrees]

Examples:
  node scripts/pr-evidence.mjs 88
  node scripts/pr-evidence.mjs eval/frame-triage-analyzer-audit --base eval/frame-triage-analyzer-audit

Default checks (same shape as CI):
  npm ci
  npm --prefix server ci
  npm run typecheck
  npm run lint
  npm test
  npm run build

--smoke also runs npm run verify:build (build + app verifier).
`);
  process.exit(code);
}

function parseArgs(argv) {
  const args = { base: 'main', smoke: false, keepWorktrees: false, target: null };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '-h' || arg === '--help') usage(0);
    else if (arg === '--base') args.base = argv[++i];
    else if (arg === '--smoke') args.smoke = true;
    else if (arg === '--keep-worktrees') args.keepWorktrees = true;
    else if (arg.startsWith('--')) throw new Error(`unknown flag: ${arg}`);
    else if (!args.target) args.target = arg;
    else throw new Error(`unexpected argument: ${arg}`);
  }
  if (!args.target) usage(1);
  return args;
}

function run(command, commandArgs, options = {}) {
  return spawnSync(command, commandArgs, {
    cwd: options.cwd || repoRoot,
    env: { ...process.env, CI: 'true', NO_COLOR: '1', FORCE_COLOR: '0', ...options.env },
    encoding: 'utf8',
    maxBuffer: 20 * 1024 * 1024,
  });
}

function git(args, options = {}) {
  const res = run('git', args, options);
  if (res.status !== 0) {
    throw new Error(`git ${args.join(' ')} failed (${res.status}):\n${res.stderr || res.stdout}`);
  }
  return res.stdout.trim();
}

function ghJson(args) {
  const res = run('gh', args);
  if (res.status !== 0) {
    throw new Error(`gh ${args.join(' ')} failed:\n${res.stderr || res.stdout}`);
  }
  return JSON.parse(res.stdout);
}

function safeName(value) {
  return String(value).replace(/[^a-zA-Z0-9._-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80) || 'target';
}

function stamp() {
  return new Date().toISOString().replace(/[-:]/g, '').replace(/\..+$/, '').replace('T', '-');
}

function redactFile(file) {
  let text = fs.readFileSync(file, 'utf8');
  for (const pattern of SECRET_PATTERNS) {
    text = text.replace(pattern, (match, prefix) => `${prefix || ''}[REDACTED]`);
  }
  fs.writeFileSync(file, text);
}

function runLogged(command, commandArgs, cwd, logPath) {
  const started = Date.now();
  const fd = fs.openSync(logPath, 'w');
  const res = spawnSync(command, commandArgs, {
    cwd,
    env: { ...process.env, CI: 'true', NO_COLOR: '1', FORCE_COLOR: '0' },
    stdio: ['ignore', fd, fd],
  });
  fs.closeSync(fd);
  redactFile(logPath);
  const durationMs = Date.now() - started;
  return { command: [command, ...commandArgs].join(' '), exitCode: res.status ?? 1, signal: res.signal || null, durationMs, logPath };
}

function tail(file, lines = 24) {
  try {
    const content = fs.readFileSync(file, 'utf8').trimEnd();
    const parts = content.split('\n');
    return parts.slice(-lines).join('\n');
  } catch {
    return '';
  }
}

function classify(base, head) {
  if (base === head) {
    return base === 0 ? 'pass on both' : `fail on both (${base})`;
  }
  if (head === 0) return 'PR-only pass after base failure';
  if (base === 0) return 'FAIL ON PR ONLY';
  return `different failures (base ${base}, PR ${head})`;
}

function resolveTarget(args) {
  const target = args.target;
  if (/^\d+$/.test(target)) {
    const pr = ghJson([
      'pr', 'view', target,
      '--json', 'number,title,author,baseRefName,headRefName,headRefOid,url,state,additions,deletions,changedFiles',
    ]);
    return {
      type: 'pr',
      id: `pr-${pr.number}`,
      pr,
      baseRef: pr.baseRefName,
      headRef: `refs/pull/${pr.number}/head`,
      headFetch: ['fetch', 'origin', `+refs/pull/${pr.number}/head:refs/remotes/origin/pr/${pr.number}`],
      headSpec: `origin/pr/${pr.number}`,
    };
  }
  git(['fetch', 'origin', args.base]);
  git(['fetch', 'origin', target]);
  return {
    type: 'branch',
    id: target,
    pr: null,
    baseRef: args.base,
    headRef: target,
    headFetch: null,
    headSpec: `origin/${target}`,
  };
}

function worktreeAdd(path, ref) {
  fs.mkdirSync(path, { recursive: true });
  git(['worktree', 'add', '--detach', path, ref]);
}

function worktreeRemove(path) {
  try {
    execFileSync('git', ['worktree', 'remove', '--force', path], { cwd: repoRoot, stdio: 'ignore' });
  } catch {
    try { fs.rmSync(path, { recursive: true, force: true }); } catch {}
  }
}

const args = parseArgs(process.argv.slice(2));
const target = resolveTarget(args);
const runId = `${safeName(target.id)}-${stamp()}`;
const outDir = path.join(repoRoot, 'test-results', 'pr-evidence', runId);
const logsDir = path.join(outDir, 'logs');
fs.mkdirSync(logsDir, { recursive: true });
const workRoot = path.join(scratchRoot, runId);
const baseWorktree = path.join(workRoot, 'base');
const headWorktree = path.join(workRoot, 'head');

console.log(`BeeTree PR evidence runner`);
console.log(`Target: ${target.type === 'pr' ? `PR #${target.pr.number} — ${target.pr.title}` : target.headRef}`);
console.log(`Output: ${path.relative(repoRoot, outDir)}`);

const startedAt = new Date().toISOString();

try {
  git(['fetch', 'origin', target.baseRef]);
  if (target.headFetch) git(target.headFetch);

  const baseSha = git(['rev-parse', `origin/${target.baseRef}`]);
  const headSha = git(['rev-parse', target.headSpec]);

  worktreeAdd(baseWorktree, baseSha);
  worktreeAdd(headWorktree, headSha);

  const steps = [
    ['1-root-install', 'Install root dependencies', 'npm', ['ci']],
    ['2-server-install', 'Install server dependencies', 'npm', ['--prefix', 'server', 'ci']],
    ['3-typecheck', 'Typecheck', 'npm', ['run', 'typecheck']],
    ['4-lint', 'Lint', 'npm', ['run', 'lint']],
    ['5-test', 'Unit tests', 'npm', ['test']],
    ['6-build', 'Production build', 'npm', ['run', 'build']],
  ];
  if (args.smoke) steps.push(['7-verify-build', 'Build + app verifier', 'npm', ['run', 'verify:build']]);

  const resultsByStep = [];
  for (const [id, label, command, commandArgs] of steps) {
    const baseLog = path.join(logsDir, `${id}.base.log`);
    const headLog = path.join(logsDir, `${id}.pr.log`);
    console.log(`→ ${label}: base`);
    const base = runLogged(command, commandArgs, baseWorktree, baseLog);
    console.log(`→ ${label}: PR head`);
    const head = runLogged(command, commandArgs, headWorktree, headLog);
    resultsByStep.push({ id, label, base, head, classification: classify(base.exitCode, head.exitCode) });
  }

  const diffNameOnly = git(['diff', '--name-only', `${baseSha}...${headSha}`]).split('\n').filter(Boolean);
  const diffShortstat = git(['diff', '--shortstat', `${baseSha}...${headSha}`]);
  const sensitive = diffNameOnly.filter((f) => /(auth|secret|token|credential|iam|workflow|package-lock\.json|package\.json|server\/|\.github\/)/i.test(f));

  const reportPath = path.join(outDir, 'report.md');
  const lines = [];
  lines.push(`# BeeTree PR Evidence — ${target.type === 'pr' ? `PR #${target.pr.number}` : target.headRef}`);
  lines.push('');
  lines.push(`Generated: ${startedAt}`);
  lines.push('');
  if (target.pr) {
    lines.push(`- PR: #${target.pr.number} — ${target.pr.title}`);
    lines.push(`- URL: ${target.pr.url}`);
    lines.push(`- Author: ${target.pr.author?.login || target.pr.author?.name || 'unknown'}`);
    lines.push(`- State: ${target.pr.state}`);
    lines.push(`- Head: ${target.headRef} @ ${headSha}`);
    lines.push(`- Base: ${target.baseRef} @ ${baseSha}`);
    lines.push(`- Changed files: ${target.pr.changedFiles} (+${target.pr.additions}/-${target.pr.deletions})`);
  } else {
    lines.push(`- Branch: ${target.headRef} @ ${headSha}`);
    lines.push(`- Base: ${target.baseRef} @ ${baseSha}`);
  }
  lines.push(`- Diff: ${diffNameOnly.length} files${diffShortstat ? ` — ${diffShortstat}` : ''}`);
  lines.push('');

  const prOnlyFailures = resultsByStep.filter((r) => r.classification === 'FAIL ON PR ONLY');
  const bothFailures = resultsByStep.filter((r) => r.base.exitCode !== 0 && r.head.exitCode !== 0);
  const passes = resultsByStep.filter((r) => r.head.exitCode === 0).length;
  lines.push(`## Verdict`);
  lines.push('');
  if (prOnlyFailures.length === 0) {
    lines.push(`No PR-only check failures were detected. ${passes}/${resultsByStep.length} checks passed on the PR head.`);
  } else {
    lines.push(`PR-only failures detected in: ${prOnlyFailures.map((r) => r.label).join(', ')}.`);
  }
  if (bothFailures.length) {
    lines.push(`Pre-existing/base failures: ${bothFailures.map((r) => r.label).join(', ')}. These are not attributable to this PR without further investigation.`);
  }
  lines.push('');
  lines.push('This is an evidence packet, not an approval. It does not cover browser/UAT behavior, production configuration, secrets, or deployment.');
  lines.push('');

  lines.push('## Check matrix');
  lines.push('');
  lines.push('| Check | Base | PR head | Result |');
  lines.push('|---|---:|---:|---|');
  for (const r of resultsByStep) {
    lines.push(`| ${r.label} | ${r.base.exitCode} | ${r.head.exitCode} | ${r.classification} |`);
  }
  lines.push('');

  lines.push('## Changed files');
  lines.push('');
  if (diffNameOnly.length === 0) lines.push('- none');
  else for (const file of diffNameOnly) lines.push(`- ${file}`);
  lines.push('');
  if (sensitive.length) {
    lines.push('## Sensitive-path files');
    lines.push('');
    for (const file of sensitive) lines.push(`- ${file}`);
    lines.push('');
  }

  lines.push('## Command ledger');
  lines.push('');
  for (const r of resultsByStep) {
    for (const [label, result] of [['base', r.base], ['PR head', r.head]]) {
      lines.push(`### ${r.label} — ${label}`);
      lines.push('');
      lines.push(`- Command: \`${result.command}\``);
      lines.push(`- Exit code: ${result.exitCode}`);
      lines.push(`- Duration: ${(result.durationMs / 1000).toFixed(1)}s`);
      lines.push(`- Log: \`${path.relative(repoRoot, result.logPath)}\``);
      lines.push('');
      lines.push('```text');
      lines.push(tail(result.logPath, 18));
      lines.push('```');
      lines.push('');
    }
  }

  lines.push('## Review notes');
  lines.push('');
  lines.push('- Verified: the commands listed above actually ran on the recorded SHAs.');
  lines.push('- Not verified: browser behavior, production data, deployment, secrets/config, human usability, and any check not listed above.');
  lines.push('- Pattern-matched only: nothing in this packet is a substitute for reading the diff.');
  lines.push(`- Worktrees were temporary under ${workRoot}`);
  lines.push('');

  fs.writeFileSync(reportPath, lines.join('\n'));
  console.log(`\nWrote ${path.relative(repoRoot, reportPath)}`);
  if (prOnlyFailures.length) process.exitCode = 2;
} catch (error) {
  const reportPath = path.join(outDir, 'report.md');
  fs.writeFileSync(reportPath, `# BeeTree PR Evidence — failed to run\n\nGenerated: ${startedAt}\n\nError:\n\n\`\`\`\n${String(error?.stack || error)}\n\`\`\`\n`);
  console.error(`Failed: ${error?.message || error}`);
  console.error(`Wrote ${path.relative(repoRoot, reportPath)}`);
  process.exitCode = 1;
} finally {
  if (!args.keepWorktrees) {
    worktreeRemove(baseWorktree);
    worktreeRemove(headWorktree);
  } else {
    console.log(`Keeping worktrees: ${workRoot}`);
  }
}

process.exit(process.exitCode ?? 0);
