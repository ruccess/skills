/** In-memory table store. Rows are copied on the way in and out. */
function createDb(seed = {}) {
  const tables = new Map(
    Object.entries(seed).map(([name, rows]) => [name, new Map(rows.map((row) => [row.id, { ...row }]))]),
  );
  const table = (name) => {
    if (!tables.has(name)) tables.set(name, new Map());
    return tables.get(name);
  };
  return {
    find: (name, id) => {
      const row = table(name).get(id);
      return row ? { ...row } : null;
    },
    list: (name) => [...table(name).values()].map((row) => ({ ...row })),
    put: (name, row) => {
      table(name).set(row.id, { ...row });
    },
  };
}

module.exports = { createDb };
