/** Key-value cache shared by the app servers. */
function createCache() {
  const entries = new Map();
  return {
    get: (key) => (entries.has(key) ? { ...entries.get(key) } : null),
    set: (key, value) => {
      entries.set(key, { ...value });
    },
    del: (key) => {
      entries.delete(key);
    },
  };
}

module.exports = { createCache };
