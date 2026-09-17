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
router.get('/dashboard', getDashboard);

// Sales
router.get('/sales', getSalesByPeriod);
router.get('/sales/daily', getDailySales);
router.get('/sales/weekly', getWeeklySales);
router.get('/sales/monthly', getMonthlySales);
router.get('/sales/yearly', getYearlySales);
router.get('/sales/product-wise', getProductWiseSales);
router.get('/sales/customer-wise', getCustomerWiseSales);
router.get('/sales/category-wise', getCategoryWiseSales);

// Purchases
router.get('/purchases', getPurchasesByPeriod);
router.get('/purchases/daily', getDailyPurchases);
router.get('/purchases/monthly', getMonthlyPurchases);
router.get('/purchases/supplier-wise', getSupplierWisePurchases);
router.get('/purchases/product-wise', getProductWisePurchases);

// Inventory
router.get('/inventory/current', getCurrentInventory);
router.get('/inventory/value', getInventoryValue);
router.get('/inventory/low-stock', getLowStockProducts);
router.get('/inventory/out-of-stock', getOutOfStockProducts);
router.get('/inventory/movements', getStockMovements);

// Financial
router.get('/financial/profit', getProfitReport);
router.get('/financial/expenses', getExpenseReport);
router.get('/financial/receivables', getReceivables);
router.get('/financial/payables', getPayables);
router.get('/financial/cash-flow', getCashFlow);

module.exports = router;
