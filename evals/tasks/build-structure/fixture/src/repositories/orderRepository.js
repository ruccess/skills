class OrderRepository {
  constructor(db) {
    this.db = db;
  }

  find(id) {
    return this.db.find('orders', id);
  }

  save(order) {
    this.db.put('orders', order);
  }
}

module.exports = { OrderRepository };
