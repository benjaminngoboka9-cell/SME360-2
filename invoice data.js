const business = {
    name: "CBM BUSINESS SOLUTIONS",
    address: "Kampala, Uganda",
    phone: "+256700000000",
    email: "info@example.com",
    currency: "UGX"
};

const supplier = {
    name: "ABC SUPPLIERS LTD",
    phone: "+256711111111",
    email: "supplier@example.com",
    address: "Kampala, Uganda"
};

const sampleInvoice = {
    invoiceNo: "SUP-0001",
    date: new Date().toISOString().split("T")[0],
    dueDate: new Date().toISOString().split("T")[0],
    supplier: supplier,
    items: [
        { name: "Product A", quantity: 10, price: 15000 },
        { name: "Product B", quantity: 5, price: 25000 }
    ],
    taxRate: 0,
    discount: 0,
    notes: "Thank you for doing business with us."
};
