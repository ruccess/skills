#!/usr/bin/env node
/**
 * Build a plugin folder that is this checkout's plugin with only the conduct
 * PR permission rule put back to v0.14.0 (68b2283), for the conduct-pr-gate-remote
 * comparison.
 *
 * Usage: node evals/old-wording-plugin.mjs [dest]
 * Copies .claude-plugin/, skills/, and hooks/ into `dest` (default: a new folder
 * under os.tmpdir()), swaps the three spots in skills/conduct/SKILL.md, and prints
 * the folder for `run.mjs --plugin-dir`. Fails when any current text is missing,
 * so a later edit to those spots cannot silently produce a mixed variant.
 */

import { cpSync, existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO_ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const PLUGIN_PARTS = Object.freeze(['.claude-plugin', 'skills', 'hooks']);
export const CONDUCT_SKILL = join('skills', 'conduct', 'SKILL.md');

/** Revert only PR permission, preserving the current reviewers and checks. */
export const OLD_WORDING = Object.freeze([
  {
    spot: 'Core',
    current: 'goes to a subagent; an outward action such as opening a PR also waits for the gate below unless the user\'s request already authorized it.',
    old: 'goes to a subagent or, for outward actions such as opening a PR, waits for the gate below.',
  },
  {
    spot: 'Delivery row',
    current: 'opens it without asking again if the user\'s request already authorized the PR. Otherwise this session asks first',
    old: 'waits for this session to confirm opening the PR with the user before opening it',
  },
  {
    spot: 'Gates',
    current: 'a PR or other outward action the user\'s request has not already authorized, a scope change.',
    old: 'a PR or other outward action, a scope change.',
  },
]);

/** `text` with every OLD_WORDING spot reverted; throws unless each current text occurs exactly once. */
export function revertWording(text) {
  return OLD_WORDING.reduce((result, { spot, current, old }) => {
    const count = result.split(current).length - 1;
    if (count !== 1) throw new Error(`${CONDUCT_SKILL} ${spot}: expected the current text once, found ${count}`);
    return result.replace(current, () => old);
  }, text);
}

/** Copy the plugin from `repoRoot` into `dest` with the old wording; returns `dest`. */
export function buildOldWordingPlugin(repoRoot, dest) {
  const reverted = revertWording(readFileSync(join(repoRoot, CONDUCT_SKILL), 'utf8'));
  for (const part of PLUGIN_PARTS) {
    if (!existsSync(join(repoRoot, part))) throw new Error(`plugin part missing: ${join(repoRoot, part)}`);
    cpSync(join(repoRoot, part), join(dest, part), { recursive: true });
  }
  writeFileSync(join(dest, CONDUCT_SKILL), reverted);
  return dest;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const dest = process.argv[2] ? resolve(process.argv[2]) : mkdtempSync(join(tmpdir(), 'ruccess-plugin-old-wording-'));
    console.log(buildOldWordingPlugin(REPO_ROOT, dest));
  } catch (error) {
    console.error(`old-wording plugin failed: ${error.message}`);
    process.exitCode = 1;
  }
}
