// Uncommitted model text belongs to this reader only. Publishing a token
// should not cause the atlas, inventory or keyboard handlers to re-render.
export function createNarrationStream() {
  let text = '';
  const readers = new Set();
  return {
    subscribe(reader) {
      readers.add(reader);
      return () => readers.delete(reader);
    },
    snapshot: () => text,
    publish(next) {
      if (text === next) return;
      text = next;
      readers.forEach(reader => reader());
    },
  };
}
