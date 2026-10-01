const cors = require('cors');
const express = require('express');
const helmet = require('helmet');
const morgan = require('morgan');
require('dotenv').config();

const PORT = process.env.PORT || 3300;
const connectDb = require('./config/db');
const authRoutes = require('./routes/authRoutes');
const BackupRoutes = require('./routes/backupRoutes');
const brandRoutes = require('./routes/brandRoutes');
const businessInfoRoutes = require('./routes/businessInfoRoutes');
const cashSessionRoutes = require('./routes/cashSessionRoutes');
const cashTransactionsRoutes = require('./routes/cashTransactionRoutes');
const categoriesRoutes = require('./routes/CategoryRoutes');
const customerRoutes = require('./routes/customerRoutes');
const DashboardRoutes = require('./routes/dashboardRoutes');
const ExpenseCategoryRoutes = require('./routes/expenseCategoryRoutes');
const ExpensesRoutes = require('./routes/expenseRoutes');
const inventoryRoutes = require('./routes/inventoryRoutes');
const InvoiceRoutes = require('./routes/invoiceRoutes');
const ProductsRoutes = require('./routes/ProductRoutes');
const ProfitAndLossRoutes = require('./routes/profitRoutes');
const purchaseReturnRoutes = require('./routes/purchaseReturnRoutes');
const purchaseRoutes = require('./routes/purchaseRoutes');
const receiptRoutes = require('./routes/receiptRoutes');
const reportsRoutes = require('./routes/reportRoutes');
const salesReturnsRoutes = require('./routes/saleReturnRoutes');
const salesRoutes = require('./routes/saleRoutes');
const supplierRoutes = require('./routes/supplierRoutes');

const app = express();

// Middleware
app.use(express.json());
app.use(helmet());
app.use(cors());
app.use(morgan('dev'));
app.use(express.urlencoded({ extended: true }));

// API Routes
app.use('/api', authRoutes);
app.use('/api', ProductsRoutes);
app.use('/api', categoriesRoutes);
app.use('/api', brandRoutes);
app.use('/api', inventoryRoutes);
app.use('/api', customerRoutes);
app.use('/api', supplierRoutes);
app.use('/api', purchaseRoutes);
app.use('/api', purchaseReturnRoutes);
app.use('/api', salesRoutes);
app.use('/api', salesReturnsRoutes);
app.use('/api', ExpensesRoutes);
app.use('/api', ExpenseCategoryRoutes);
app.use('/api', cashSessionRoutes);
app.use('/api', cashTransactionsRoutes);
app.use('/api', InvoiceRoutes);
app.use('/api', receiptRoutes);
app.use('/api', businessInfoRoutes);
app.use('/api', reportsRoutes);
app.use('/api', ProfitAndLossRoutes);
app.use('/api', DashboardRoutes);
app.use('/api', BackupRoutes);

// Basic health check
app.get('/', (req, res) => {
  res.status(200).json({
    success: true,
    message: 'Siflo Backend API is running',
  });
});

// Export Express app for Vercel
module.exports = app;

if (require.main === module) {
  connectDb()
    .then(() => {
      app.listen(PORT, '0.0.0.0', () => {
        console.log(`Server running at http://localhost:${PORT}`);
      });
    })
    .catch(error => {
      console.error('Database connection failed:', error);
      throw error;
    });
}
