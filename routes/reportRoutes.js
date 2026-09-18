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

// Dashboard
router.get('/dashboard-reports', getDashboard);

// Sales
router.get('/sales-reports', getSalesByPeriod);
router.get('/sales/daily-reports', getDailySales);
router.get('/sales/weekly-reports', getWeeklySales);
router.get('/sales/monthly-reports', getMonthlySales);
router.get('/sales/yearly-reports', getYearlySales);
router.get('/sales/product-wise-reports', getProductWiseSales);
router.get('/sales/customer-wise-reports', getCustomerWiseSales);
router.get('/sales/category-wise-reports', getCategoryWiseSales);

// Purchases
router.get('/purchases-reports', getPurchasesByPeriod);
router.get('/purchases/daily-reports', getDailyPurchases);
router.get('/purchases/monthly-reports', getMonthlyPurchases);
router.get('/purchases/supplier-wise-reports', getSupplierWisePurchases);
router.get('/purchases/product-wise-reports', getProductWisePurchases);

// Inventory
router.get('/inventory/current-reports', getCurrentInventory);
router.get('/inventory/value-reports', getInventoryValue);
router.get('/inventory/low-stock-reports', getLowStockProducts);
router.get('/inventory/out-of-stock-reports', getOutOfStockProducts);
router.get('/inventory/movements-reports', getStockMovements);

// Financial
router.get('/financial/profit-reports', getProfitReport);
router.get('/financial/expenses-reports', getExpenseReport);
router.get('/financial/receivables-reports', getReceivables);
router.get('/financial/payables-reports', getPayables);
router.get('/financial/cash-flow-reports', getCashFlow);

module.exports = router;
