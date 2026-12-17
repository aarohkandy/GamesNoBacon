import assert from 'node:assert/strict';

const START_ID = 'returns';

// Choices write a small set of flat flag values and integer bond deltas.
// Intern each half independently: changing a bond never copies the flags.
// The key is constructed only on a cache miss for an actual state change.
function recordPool() {
  const records = new Map();
  return record => {
    const key = JSON.stringify(Object.keys(record).sort().map(name =>
      record[name] === undefined ? [name] : [name, record[name]]));
    if (!records.has(key)) records.set(key, Object.freeze(record));
    return records.get(key);
  };
}

function updater(changes, intern, additive = false) {
  const fields = Object.entries(changes ?? {});
  if (!fields.length) return null;
  const results = new WeakMap();
  return source => {
    if (results.has(source)) return results.get(source);
    let draft;
    for (const [name, value] of fields) {
      const next = additive ? (source[name] ?? 0) + value : value;
      if (Object.hasOwn(source, name) && source[name] === next) continue;
      draft ??= { ...source };
      draft[name] = next;
    }
    const result = draft ? intern(draft) : source;
    results.set(source, result);
    return result;
  };
}

function statePool() {
  const flags = recordPool();
  const bonds = recordPool();
  const combinations = new Map();
  function pair(flags, bonds) {
    if (!combinations.has(flags)) combinations.set(flags, new Map());
    const group = combinations.get(flags);
    if (!group.has(bonds)) group.set(bonds, Object.freeze({ flags, bonds }));
    return group.get(bonds);
  }

  return {
    initial: pair(flags({}), bonds({ ines: 0, sil: 0, teo: 0 })),
    compile(node) {
      const labels = new Set();
      const edges = node.choices.map(choice => {
        labels.add(choice.label);
        const set = updater(choice.set, flags);
        const adjust = updater(choice.bond, bonds, true);
        return {
          choice,
          key: node.id + '\0' + choice.id,
          step: Object.freeze({ choice: choice.id, from: node.id, to: choice.to }),
          apply: set || adjust ? state => pair(
            set ? set(state.flags) : state.flags,
            adjust ? adjust(state.bonds) : state.bonds,
          ) : null,
        };
      });
      // Only mutually exclusive variants can legitimately share a label.
      return { edges, checkLabels: labels.size !== edges.length };
    },
  };
}

function witness(parent, lastStep) {
  const path = lastStep ? [lastStep] : [];
  for (let link = parent; link?.step; link = link.parent) path.push(link.step);
  return path.reverse();
}

/**
 * Breadth-first over all distinct scene/state pairs. Admission happens before
 * queueing, so converging paths neither duplicate work nor displace the first
 * (shortest) witness. Only nonterminal configurations need queue entries.
 */
export function exploreStory(nodes, startId = START_ID, maxConfigurations = 500_000) {
  const byId = new Map(nodes.map(node => [node.id, node]));
  assert.equal(byId.size, nodes.length, 'node IDs must be unique');
  assert.ok(byId.has(startId), `missing start node ${startId}`);
  assert.ok(Number.isSafeInteger(maxConfigurations) && maxConfigurations > 0, 'invalid configuration limit');
  checkDag(byId, startId);

  const pool = statePool();
  const queue = [];
  const reachableNodes = new Set();
  const reachableChoices = new Set();
  const statesByNode = new Map();
  const pathsByEnding = new Map();
  const compiled = new Map();
  let visitedConfigurations = 0;

  function admit(id, state, parent, step) {
    // Canonical state identity is the complete seen key within this scene.
    // Reuse this set as the result rather than storing a second seen index.
    let seen = statesByNode.get(id);
    if (!seen) {
      seen = new Set();
      statesByNode.set(id, seen);
      reachableNodes.add(id);
      compiled.set(id, pool.compile(byId.get(id)));
    }
    if (seen.has(state)) return;
    if (++visitedConfigurations > maxConfigurations) {
      assert.fail(`story exceeded ${maxConfigurations} reachable configurations`);
    }
    seen.add(state);
    if (byId.get(id).ending) {
      if (!pathsByEnding.has(id)) pathsByEnding.set(id, witness(parent, step));
    } else {
      queue.push({ id, state, parent, step });
    }
  }

  admit(startId, pool.initial, null, null);
  const labels = new Set();
  for (let cursor = 0; cursor < queue.length; cursor++) {
    const entry = queue[cursor];
    queue[cursor] = null;
    const { id, state } = entry;
    const { edges, checkLabels } = compiled.get(id);
    if (checkLabels) labels.clear();
    let found = false;
    for (const { choice, key, step, apply } of edges) {
      if (choice.when && !choice.when(state)) continue;
      if (checkLabels) {
        if (labels.has(choice.label)) assert.fail(`${id} exposes duplicate label ${choice.label}`);
        labels.add(choice.label);
      }
      found = true;
      reachableChoices.add(key);
      admit(step.to, apply ? apply(state) : state, entry, step);
    }
    if (!found) assert.fail(`${id} has no available choices for ${JSON.stringify(state)}`);
  }

  // Preserve the public array API and first-visit order used by voice capture.
  for (const [id, states] of statesByNode) statesByNode.set(id, [...states]);
  return { byId, pathsByEnding, reachableChoices, reachableNodes, statesByNode, visitedConfigurations };
}

function checkDag(byId, startId) {
  const visiting = new Set();
  const visited = new Set();
  const stack = [];
  function enter(id) {
    if (visiting.has(id)) assert.fail(`story cycle: ${[...visiting, id].join(' -> ')}`);
    const node = byId.get(id);
    if (!node) assert.fail(`${stack.at(-1)?.node.id ?? 'root'} points to missing node ${id}`);
    visiting.add(id);
    stack.push({ node, next: 0 });
  }
  enter(startId);
  while (stack.length) {
    const entry = stack.at(-1);
    const { node } = entry;
    if (entry.next === node.choices.length) {
      stack.pop();
      visiting.delete(node.id);
      visited.add(node.id);
      continue;
    }
    const id = node.choices[entry.next++].to;
    if (!visited.has(id)) enter(id);
  }
}

export function assertStaticDag(nodes, startId = START_ID) {
  checkDag(new Map(nodes.map(node => [node.id, node])), startId);
}

export function routeOf(id) {
  return ['pump', 'spire', 'ferry'].find((route) => id.startsWith(`${route}-`)) ?? null;
}
