const cors = require('cors');
const express = require('express');
const helmet = require('helmet');
const morgan = require('morgan');

require('dotenv').config();

const connectDb = require('./config/db');
const authRoutes = require('./routes/authRoutes');
const backupRoutes = require('./routes/backupRoutes');
const brandRoutes = require('./routes/brandRoutes');
const businessInfoRoutes = require('./routes/businessInfoRoutes');
const cashSessionRoutes = require('./routes/cashSessionRoutes');
const cashTransactionRoutes = require('./routes/cashTransactionRoutes');
const categoryRoutes = require('./routes/CategoryRoutes');
const customerRoutes = require('./routes/customerRoutes');
const dashboardRoutes = require('./routes/dashboardRoutes');
const expenseCategoryRoutes = require('./routes/expenseCategoryRoutes');
const expenseRoutes = require('./routes/expenseRoutes');
const inventoryRoutes = require('./routes/inventoryRoutes');
const invoiceRoutes = require('./routes/invoiceRoutes');
const productRoutes = require('./routes/ProductRoutes');
const profitRoutes = require('./routes/profitRoutes');
const purchaseReturnRoutes = require('./routes/purchaseReturnRoutes');
const purchaseRoutes = require('./routes/purchaseRoutes');
const receiptRoutes = require('./routes/receiptRoutes');
const reportRoutes = require('./routes/reportRoutes');
const saleReturnRoutes = require('./routes/saleReturnRoutes');
const salesRoutes = require('./routes/saleRoutes');
const supplierRoutes = require('./routes/supplierRoutes');

const app = express();
const PORT = process.env.PORT || 3300;

// Middleware
app.use(cors());
app.use(helmet());
app.use(morgan('dev'));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Health check
app.get('/', (req, res) => {
  res.status(200).json({
    success: true,
    message: 'Siflo Backend API is running',
  });
});

// Connect to MongoDB before handling API requests
app.use('/api', async (req, res, next) => {
  try {
    await connectDb();
    next();
  } catch (error) {
    console.error('MongoDB connection error:', error.message);

    return res.status(503).json({
      success: false,
      message: 'Database connection unavailable',
    });
  }
});
app.get('/api/now', (req, res) => {
  const now = new Date();
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  const end = new Date();
  end.setHours(23, 59, 59, 999);
  res.json({
    processTZ: process.env.TZ || null,
    offsetMin: now.getTimezoneOffset(),
    nowLocal: now.toString(),
    nowIso: now.toISOString(),
    todayStart: start.toISOString(),
    todayEnd: end.toISOString(),
  });
});

// API routes
app.use('/api', authRoutes);
app.use('/api', backupRoutes);
app.use('/api', brandRoutes);
app.use('/api', businessInfoRoutes);
app.use('/api', cashSessionRoutes);
app.use('/api', cashTransactionRoutes);
app.use('/api', categoryRoutes);
app.use('/api', customerRoutes);
app.use('/api', dashboardRoutes);
app.use('/api', expenseCategoryRoutes);
app.use('/api', expenseRoutes);
app.use('/api', inventoryRoutes);
app.use('/api', invoiceRoutes);
app.use('/api', productRoutes);
app.use('/api', profitRoutes);
app.use('/api', purchaseReturnRoutes);
app.use('/api', purchaseRoutes);
app.use('/api', receiptRoutes);
app.use('/api', reportRoutes);
app.use('/api', saleReturnRoutes);
app.use('/api', salesRoutes);
app.use('/api', supplierRoutes);

// Handle unknown routes
app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: `Route not found: ${req.method} ${req.originalUrl}`,
  });
});

// Global error handler
app.use((err, req, res, _next) => {
  console.error('Unhandled application error:', err);

  res.status(err.status || 500).json({
    success: false,
    message:
      process.env.NODE_ENV === 'production'
        ? 'Internal server error'
        : err.message || 'Internal server error',
  });
});

// Export the Express app for Vercel
module.exports = app;

// Start the server only when running locally
if (require.main === module) {
  connectDb()
    .then(() => {
      app.listen(PORT, '0.0.0.0', () => {
        console.log(`Siflo Backend running at http://localhost:${PORT}`);
      });
    })
    .catch(error => {
      console.error('Database connection failed:', error);
      throw error;
    });
}
