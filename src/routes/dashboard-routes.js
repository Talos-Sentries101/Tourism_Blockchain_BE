const express = require('express');
const dashboardController = require('../controllers/dashboard-controller');
const { authenticate, authorize, rateLimiter } = require('../middleware/auth');

const router = express.Router();

// Apply authentication and authorization for dashboard routes
router.use(authenticate);
router.use(authorize(['tourism_dept', 'police', 'admin']));
router.use(rateLimiter(200, 15 * 60 * 1000)); // 200 requests per 15 minutes for dashboard

// Dashboard routes
router.get('/stats', dashboardController.getDashboardStats);
router.get('/clusters', dashboardController.getTouristClusters);
router.get('/high-risk-zones', dashboardController.getHighRiskZones);
router.get('/alerts', dashboardController.getActiveAlerts);
router.get('/real-time-locations', dashboardController.getRealTimeLocations);
router.get('/search', dashboardController.searchTourists);

module.exports = router;