/**
 * Minimal object pool to avoid per-frame allocations (particles, transient
 * hitboxes). Reuses instances instead of creating garbage each frame.
 */
export class ObjectPool<T> {
  private readonly free: T[] = [];
  private readonly active: T[] = [];
  private readonly factory: () => T;
  private readonly reset: (obj: T) => void;

  constructor(factory: () => T, reset: (obj: T) => void, prealloc = 0) {
    this.factory = factory;
    this.reset = reset;
    for (let i = 0; i < prealloc; i++) this.free.push(factory());
  }

  /** Take an instance (reused or freshly created) and mark it active. */
  acquire(): T {
    const obj = this.free.pop() ?? this.factory();
    this.active.push(obj);
    return obj;
  }

  /** Return one instance to the pool. */
  release(obj: T): void {
    const i = this.active.indexOf(obj);
    if (i !== -1) this.active.splice(i, 1);
    this.reset(obj);
    this.free.push(obj);
  }

  /** Iterate active instances; return false from fn to release that instance. */
  forEachActive(fn: (obj: T) => boolean): void {
    for (let i = this.active.length - 1; i >= 0; i--) {
      const obj = this.active[i];
      if (!fn(obj)) {
        this.active.splice(i, 1);
        this.reset(obj);
        this.free.push(obj);
      }
    }
  }

  get activeCount(): number {
    return this.active.length;
  }

  releaseAll(): void {
    for (const obj of this.active) {
      this.reset(obj);
      this.free.push(obj);
    }
    this.active.length = 0;
  }
}
