const express = require('express');
const touristController = require('../controllers/tourist-controller');
const { authenticate, authorize, rateLimiter } = require('../middleware/auth');

const router = express.Router();

// Apply rate limiting to all routes
router.use(rateLimiter(100, 15 * 60 * 1000)); // 100 requests per 15 minutes

// Public routes (for tourist registration at entry points)
router.post('/register', touristController.createTourist);

// Protected routes (require authentication)
router.use(authenticate);

// Tourist management
router.get('/:touristId', touristController.getTourist);
router.post('/:touristId/location', touristController.updateLocation);
router.get('/:touristId/location-history', touristController.getLocationHistory);
router.post('/:touristId/emergency', touristController.activateEmergency);
router.post('/:touristId/checkout', touristController.checkoutTourist);

module.exports = router;