// data.js
// Demo data for SME360. The app copies this into localStorage on first run.

const SME360_DEFAULT_DATA = {
  business: {
    name: "Ranzo shopie"
  },
  products: [
    { id: "P001", name: "Cement 50kg", stock: 18, threshold: 10, price: 38000 },
    { id: "P002", name: "Cooking Oil 1L", stock: 7, threshold: 10, price: 8500 },
    { id: "P003", name: "Sugar 1kg", stock: 35, threshold: 15, price: 4500 },
    { id: "P004", name: "Soda 500ml", stock: 42, threshold: 15, price: 2500 }
  ],
  customers: [
    { id: "C001", name: "John Traders", phone: "0700000001", balance: 120000 },
    { id: "C002", name: "Mary Shop", phone: "0700000002", balance: 45000 }
  ],
  sales: [
    {
      id: "S001", productId: "P001", productName: "Cement 50kg",
      quantity: 2, unitPrice: 38000, total: 76000, paid: 76000,
      method: "Cash", customerId: "", date: "2026-09-26T08:30:00"
    },
    {
      id: "S002", productId: "P003", productName: "Sugar 1kg",
      quantity: 10, unitPrice: 4500, total: 45000, paid: 25000,
      method: "Credit", customerId: "C001", date: "2026-09-26T09:10:00"
    }
  ],
  expenses: [
    {
      id: "E001", category: "Transport", description: "Supplier delivery",
      amount: 30000, method: "Cash", date: "2026-09-26T08:00:00"
    }
  ],
  payments: [
    {
      id: "PAY001", customerId: "C001", amount: 50000,
      method: "Mobile Money", date: "2026-09-25T14:00:00"
    }
  ],
  notifications: []
};
 
