const VERSION = 1;
const START = 'returns';

// A piece of the night writes what happened onto the choice taken next: 'cost+cracked'.
// The saved path keeps the whole string; a mark becomes a flag, and readers of the history see the choice's own id.
export const base = id => id.split('+')[0];
const MARK = /^[a-z]+$/;

function fixedState(flags, bonds) {
  return Object.freeze({ flags: Object.freeze(flags), bonds: Object.freeze(bonds) });
}

function initialState() {
  return fixedState({}, { sil: 0, teo: 0, ines: 0 });
}

function apply(state, choice, marks = []) {
  const bonds = { ...state.bonds };
  for (const [name, delta] of Object.entries(choice.bond ?? {})) {
    if (!Object.hasOwn(bonds, name) || !Number.isInteger(delta)) {
      throw new Error(`Invalid relationship change for ${name}`);
    }
    bonds[name] += delta;
  }
  return fixedState({ ...state.flags, ...choice.set, ...Object.fromEntries(marks.map(mark => [mark, true])) }, bonds);
}

/**
 * Decisions are the source of truth. Saves carry a witness path for each
 * discovered branch, so restoring and replaying use the same rules as play.
 */
export class Game {
  #nodes = new Map();
  #state = initialState();
  #history = [];
  #line = 0;
  #seen = new Map([[START, new Set()]]);
  #firstVisit = new Map([[START, []]]);
  #routes = [];
  // One validated witness for the last completed reading of each ending.
  // A later partial reading must not replace a completed path or its coda.
  #endings = new Map();

  constructor(nodes, save = null) {
    for (const node of nodes) {
      if (this.#nodes.has(node.id)) throw new Error(`Duplicate scene: ${node.id}`);
      this.#nodes.set(node.id, node);
    }
    if (!this.#nodes.has(START)) throw new Error(`Missing start scene: ${START}`);
    this.restart();
    if (save !== null) this.#restore(save);
  }

  get node() { return this.#nodes.get(this.#history.at(-1).id); }
  get state() { return this.#state; }
  get history() {
    return this.#history.map(({ id, choice }) => {
      if (choice === null) return { id, choice };
      const [pick, ...marks] = choice.split('+');
      return marks.length ? { id, choice: pick, marks } : { id, choice: pick };
    });
  }
  get line() { return this.#line; }
  get choices() { return this.node.choices.filter(c => !c.when || c.when(this.#state)); }
  get ended() { return Boolean(this.node.ending) && this.#line === this.node.lines.length; }
  get endings() { return [...this.#endings.keys()]; }

  get completedDecisions() {
    return Object.fromEntries([...this.#endings].map(([id, { decision }]) => [id, { id: decision.id, choice: base(decision.choice) }]));
  }

  completedState(id) {
    return this.#endings.get(id)?.state ?? null;
  }

  #recordEnding() {
    this.#endings.set(this.node.id, {
      path: this.#path(),
      state: this.#state,
      decision: { ...this.#history.at(-2) },
    });
  }

  get discoveries() {
    return Object.fromEntries([...this.#seen].map(([id, choices]) => [id, [...new Set([...choices].map(base))]]));
  }

  advance() {
    if (this.#line === this.node.lines.length) throw new Error('No more lines in this scene');
    this.#line++;
    if (this.ended) this.#recordEnding();
  }

  choose(choiceId) {
    if (this.#line !== this.node.lines.length) throw new Error('Finish the scene before choosing');
    this.#take(choiceId, true);
  }

  restart() {
    this.#state = initialState();
    this.#history = [{ id: START, choice: null }];
    this.#line = 0;
  }

  replay(nodeId) {
    if (!this.#firstVisit.has(nodeId)) throw new Error(`Undiscovered scene: ${nodeId}`);
    const index = this.#history.findLastIndex(entry => entry.id === nodeId);
    const completed = this.#endings.get(nodeId);
    const path = completed?.path ?? (index < 0 ? this.#firstVisit.get(nodeId) : this.#path().slice(0, index));
    this.#follow(path, false);
  }

  serialize() {
    return {
      version: VERSION,
      path: this.#path(),
      line: this.#line,
      discoveries: this.#routes.map(path => [...path]),
      endings: this.endings,
      endingPaths: Object.fromEntries([...this.#endings].map(([id, record]) => [id, [...record.path]])),
    };
  }

  #path() {
    return this.#history.slice(0, -1).map(entry => entry.choice);
  }

  #take(choiceId, discover) {
    const scene = this.node.id;
    const [pick, ...marks] = String(choiceId).split('+');
    const choice = this.choices.find(c => c.id === pick);
    if (!marks.every(mark => MARK.test(mark))) throw new Error(`Invalid mark in ${scene}: ${choiceId}`);
    if (!choice) throw new Error(`Unavailable choice in ${scene}: ${choiceId}`);
    if (!this.#nodes.has(choice.to)) throw new Error(`Unknown destination: ${choice.to}`);
    const seen = this.#seen.get(scene);
    if (!discover && !seen.has(choiceId)) throw new Error('Current path contains undiscovered choices');

    this.#state = apply(this.#state, choice, marks);
    this.#history.at(-1).choice = choiceId;
    this.#history.push({ id: choice.to, choice: null });
    this.#line = 0;
    if (seen.has(choiceId)) return;

    seen.add(choiceId);
    const path = this.#path();
    if (!this.#seen.has(choice.to)) {
      this.#seen.set(choice.to, new Set());
      this.#firstVisit.set(choice.to, path);
    }
    // A longer route covers all the preceding discoveries on its own prefix.
    const previous = this.#routes.at(-1);
    if (previous && previous.every((id, i) => id === path[i])) this.#routes.pop();
    this.#routes.push(path);
  }

  #follow(path, discover) {
    if (!Array.isArray(path)) throw new Error('Expected a decision path');
    this.restart();
    for (const id of path) this.#take(id, discover);
  }

  #restore(save) {
    if (save.version !== VERSION) throw new Error('Unsupported Afterlight save version');
    if (!Array.isArray(save.discoveries) || !Array.isArray(save.endings)) {
      throw new Error('Invalid Afterlight save data');
    }
    try {
      for (const path of save.discoveries) this.#follow(path, true);
      const hasPaths = Object.hasOwn(save, 'endingPaths');
      const paths = save.endingPaths;
      if (hasPaths && (!paths || typeof paths !== 'object' || Array.isArray(paths)
          || Object.keys(paths).length !== save.endings.length)) {
        throw new Error('Invalid completed paths');
      }
      for (const id of save.endings) {
        if (!this.#seen.has(id) || !this.#nodes.get(id).ending || this.#endings.has(id)) {
          throw new Error('Invalid completed ending');
        }
        // Legacy saves only recorded visits. The original witness is the
        // best available fallback unless the active save is a finished run.
        if (hasPaths && !Object.hasOwn(paths, id)) throw new Error('Missing completed path');
        this.#follow(hasPaths ? paths[id] : this.#firstVisit.get(id), false);
        if (this.node.id !== id) throw new Error('Path does not lead to its recorded ending');
        this.#recordEnding();
      }
      this.#follow(save.path, false);
      if (!Number.isInteger(save.line) || save.line < 0 || save.line > this.node.lines.length) {
        throw new Error('Invalid line position');
      }
      this.#line = save.line;
      if (this.ended) {
        const completed = this.#endings.get(this.node.id);
        if (!completed) throw new Error('Missing completed ending');
        if (hasPaths && (completed.path.length !== save.path.length
            || completed.path.some((choice, i) => choice !== save.path[i]))) {
          throw new Error('Active ending has a different completed path');
        }
        if (!hasPaths) this.#recordEnding();
      }
    } catch (error) {
      throw new Error(`Invalid Afterlight save: ${error.message}`, { cause: error });
    }
  }
}
