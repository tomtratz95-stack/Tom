/**
 * Snapshot-based undo/redo. Simpler and more robust than a command log for an
 * editor: before each edit we push a deep copy of the previous state; undo/redo
 * swap between the past and future stacks.
 */
export class History<T> {
  private past: T[] = [];
  private future: T[] = [];
  private readonly clone: (v: T) => T;
  private readonly limit: number;

  constructor(clone: (v: T) => T, limit = 200) {
    this.clone = clone;
    this.limit = limit;
  }

  /** Record `prev` as an undoable checkpoint. Call BEFORE mutating state. */
  push(prev: T): void {
    this.past.push(this.clone(prev));
    if (this.past.length > this.limit) this.past.shift();
    this.future.length = 0;
  }

  /** Returns the state to restore, or null if nothing to undo. */
  undo(current: T): T | null {
    const prev = this.past.pop();
    if (prev === undefined) return null;
    this.future.push(this.clone(current));
    return prev;
  }

  /** Returns the state to restore, or null if nothing to redo. */
  redo(current: T): T | null {
    const next = this.future.pop();
    if (next === undefined) return null;
    this.past.push(this.clone(current));
    return next;
  }

  get canUndo(): boolean {
    return this.past.length > 0;
  }
  get canRedo(): boolean {
    return this.future.length > 0;
  }

  clear(): void {
    this.past.length = 0;
    this.future.length = 0;
  }
}
