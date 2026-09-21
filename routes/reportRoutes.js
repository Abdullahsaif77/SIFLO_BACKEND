const express = require('express');
const router = express.Router();

const {
  getDashboard,
  getSalesByPeriod,
  getDailySales,
  getWeeklySales,
  getMonthlySales,
  getYearlySales,
  getProductWiseSales,
  getCustomerWiseSales,
  getCategoryWiseSales,
  getPurchasesByPeriod,
  getDailyPurchases,
  getMonthlyPurchases,
  getSupplierWisePurchases,
  getProductWisePurchases,
  getCurrentInventory,
  getInventoryValue,
  getLowStockProducts,
  getOutOfStockProducts,
  getStockMovements,
  getProfitReport,
  getExpenseReport,
  getReceivables,
  getPayables,
  getCashFlow,
} = require('../controllers/reportController');
const { authMiddleware } = require('../middlewares/authMiddleware');

// Dashboard
router.get('/dashboard-reports', authMiddleware, getDashboard);

// Sales
router.get('/sales-reports', authMiddleware, getSalesByPeriod);
router.get('/sales/daily-reports', authMiddleware, getDailySales);
router.get('/sales/weekly-reports', authMiddleware, getWeeklySales);
router.get('/sales/monthly-reports', authMiddleware, getMonthlySales);
router.get('/sales/yearly-reports', authMiddleware, getYearlySales);
router.get('/sales/product-wise-reports', authMiddleware, getProductWiseSales);
router.get('/sales/customer-wise-reports', authMiddleware, getCustomerWiseSales);
router.get('/sales/category-wise-reports', authMiddleware, getCategoryWiseSales);

// Purchases
router.get('/purchases-reports', authMiddleware, getPurchasesByPeriod);
router.get('/purchases/daily-reports', authMiddleware, getDailyPurchases);
router.get('/purchases/monthly-reports', authMiddleware, getMonthlyPurchases);
router.get('/purchases/supplier-wise-reports', authMiddleware, getSupplierWisePurchases);
router.get('/purchases/product-wise-reports', authMiddleware, getProductWisePurchases);

// Inventory
router.get('/inventory/current-reports', authMiddleware, getCurrentInventory);
router.get('/inventory/value-reports', authMiddleware, getInventoryValue);
router.get('/inventory/low-stock-reports', authMiddleware, getLowStockProducts);
router.get('/inventory/out-of-stock-reports', authMiddleware, getOutOfStockProducts);
router.get('/inventory/movements-reports', authMiddleware, getStockMovements);

// Financial
router.get('/financial/profit-reports', authMiddleware, getProfitReport);
router.get('/financial/expenses-reports', authMiddleware, getExpenseReport);
router.get('/financial/receivables-reports', authMiddleware, getReceivables);
router.get('/financial/payables-reports', authMiddleware, getPayables);
router.get('/financial/cash-flow-reports', authMiddleware, getCashFlow);

module.exports = router;
