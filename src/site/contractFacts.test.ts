import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { EVENTS, SOURCE_EXCERPT, V1_GROUPS, V2_EVENTS, V2_GROUPS, V2_OWN_KEY_CALLS, V2_OWN_KEY_GUARDS, V2_SOURCE_EXCERPT, WRITE_FUNCTIONS } from './contractFacts.ts';
import type { FunctionGroup, RealmFunction } from './contractFacts.ts';

// The contract page is written by hand, so these tests hold it to the Gno
// source: a call, a refusal or an event that the page names must be there, and
// the source may not have a call or an event that the page leaves out.
const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const V1 = read('../../contracts/markets.gno');
const V2 = read('../../contracts/v2/markets.gno');

// Every top-level function of a Gno file: its name and its text up to the next one.
function functions(source: string): Map<string, string> {
  const starts = [...source.matchAll(/^func (\w+)\(/gm)];
  return new Map(starts.map((match, index) => [match[1], source.slice(match.index, starts[index + 1]?.index ?? source.length)]));
}
// A call's own text and that of every helper it reaches in the same file.
function reach(all: Map<string, string>, name: string, seen = new Set<string>()): string {
  if (seen.has(name)) return '';
  seen.add(name);
  const body = all.get(name) ?? '';
  return body + [...body.matchAll(/\b([A-Za-z_]\w*)\(/g)].map(match => match[1]).filter(called => all.has(called)).map(called => reach(all, called, seen)).join('');
}
// The messages a function refuses with in its own body.
const refusals = (body: string) => [...body.matchAll(/(?:require\(.*, |panic\()"([^"]+)"\)/g)].map(match => match[1]);
// The calls that change state take the realm as their first parameter.
const stateCalls = (source: string) => [...source.matchAll(/^func (\w+)\(cur realm/gm)].map(match => match[1]);
const emitted = (source: string) => [...new Set([...source.matchAll(/chain\.Emit\("(\w+)"/g)].map(match => match[1]))];

function hold(source: string, documented: RealmFunction[], everyRefusal: boolean) {
  const all = functions(source);
  assert.deepEqual(documented.map(fn => fn.name).sort(), stateCalls(source).sort());
  for (const fn of documented) {
    const body = all.get(fn.name);
    assert.ok(body, `${fn.name} is not in the source`);
    assert.equal(fn.signature, body.slice('func '.length, body.indexOf(' {\n')).replace('(cur realm', '(cur'));
    const within = reach(all, fn.name);
    for (const guard of fn.guards) assert.ok(within.includes(`"${guard}"`), `${fn.name} never refuses with "${guard}"`);
    if (everyRefusal) for (const message of refusals(body)) assert.ok(fn.guards.includes(message), `${fn.name} also refuses with "${message}"`);
  }
}

// Every line of a shown excerpt, other than the elisions, is a line of Buy.
function quoted(source: string, excerpt: readonly (readonly [string, string])[]) {
  const buy = (functions(source).get('Buy') ?? '').split('\n').map(line => line.trim());
  const lines = excerpt.map(([, text]) => text).join('').split('\n').map(line => line.trim()).filter(line => line !== '// …');
  assert.ok(lines.length > 3);
  for (const line of lines) assert.ok(buy.includes(line), `Buy has no line "${line}"`);
}

test('the page names every state-changing call of Markets v2, with its signature and every refusal of its own', () => {
  hold(V2, V2_GROUPS.flatMap(group => group.functions), true);
  for (const guard of V2_OWN_KEY_GUARDS) assert.ok(V2.includes(`"${guard}"`), guard);
  // The calls the page marks as needing the account's own key are the ones that check it.
  const all = functions(V2);
  assert.deepEqual([...V2_OWN_KEY_CALLS].sort(), stateCalls(V2).filter(name => reach(all, name).includes('assertOwnKey(')).sort());
  // Every call of "Roles and settings" is one of them, as that stage's line says.
  for (const fn of V2_GROUPS.find(group => group.title === 'Roles and settings')?.functions ?? []) assert.ok(V2_OWN_KEY_CALLS.includes(fn.name), fn.name);
});

test('the page names every state-changing call of Markets v1 with refusals that are in its source', () => {
  hold(V1, WRITE_FUNCTIONS, false);
});

// The page says coins enter through the calls of "Money in" and leave through
// those of "Money out", and no other: every other call refuses coins, and only
// those of "Money out" reach the realm's banker.
function money(source: string, groups: FunctionGroup[]) {
  const all = functions(source);
  const calls = stateCalls(source);
  const names = (title: string) => (groups.find(group => group.title === title)?.functions ?? []).map(fn => fn.name).sort();
  assert.deepEqual(calls.filter(name => reach(all, name).includes('singleSend()')).sort(), names('Money in'));
  for (const name of calls) if (!names('Money in').includes(name)) assert.ok(reach(all, name).includes('assertNoSend()'), `${name} does not refuse coins`);
  assert.deepEqual(calls.filter(name => reach(all, name).includes('.SendCoins(')).sort(), names('Money out'));
}

test('coins enter and leave each realm only through the calls the page names for it', () => {
  money(V2, V2_GROUPS);
  money(V1, V1_GROUPS);
  assert.deepEqual(V1_GROUPS.flatMap(group => group.functions).map(fn => fn?.name).sort(), WRITE_FUNCTIONS.map(fn => fn.name).sort());
});

test('the page lists exactly the events each realm emits', () => {
  assert.deepEqual([...V2_EVENTS].sort(), emitted(V2).sort());
  assert.deepEqual([...EVENTS].sort(), emitted(V1).sort());
});

test('the purchase guards shown on the page are lines of Buy', () => {
  quoted(V2, V2_SOURCE_EXCERPT);
  quoted(V1, SOURCE_EXCERPT);
});
