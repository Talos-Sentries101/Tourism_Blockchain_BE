const database = require('../database/supabase');
const solanaClient = require('../blockchain/solana-client');
const anomalyDetection = require('../services/anomaly-detection');
const logger = require('../utils/logger');
const { v4: uuidv4 } = require('uuid');
const Joi = require('joi');

// Validation schemas
const createTouristSchema = Joi.object({
  name: Joi.string().required().min(2).max(100),
  email: Joi.string().email().required(),
  phone: Joi.string().required().pattern(/^\+?[1-9]\d{1,14}$/),
  nationality: Joi.string().required().min(2).max(3),
  kycData: Joi.object({
    passportNumber: Joi.string().when('kycType', { is: 'passport', then: Joi.required() }),
    aadhaarNumber: Joi.string().when('kycType', { is: 'aadhaar', then: Joi.required() }),
    kycType: Joi.string().valid('passport', 'aadhaar').required()
  }).required(),
  itinerary: Joi.object({
    startDate: Joi.date().required(),
    endDate: Joi.date().greater(Joi.ref('startDate')).required(),
    locations: Joi.array().items(Joi.object({
      name: Joi.string().required(),
      latitude: Joi.number().min(-90).max(90).required(),
      longitude: Joi.number().min(-180).max(180).required(),
      plannedArrival: Joi.date().required()
    })).required()
  }).required(),
  emergencyContacts: Joi.array().items(Joi.object({
    name: Joi.string().required(),
    relationship: Joi.string().required(),
    phone: Joi.string().required(),
    email: Joi.string().email()
  })).min(1).required()
});

const locationUpdateSchema = Joi.object({
  latitude: Joi.number().min(-90).max(90).required(),
  longitude: Joi.number().min(-180).max(180).required(),
  accuracy: Joi.number().positive(),
  timestamp: Joi.date().default(() => new Date()),
  metadata: Joi.object()
});

class TouristController {
  // Create a new tourist ID
  async createTourist(req, res) {
    try {
      // Validate input
      const { error, value } = createTouristSchema.validate(req.body);
      if (error) {
        return res.status(400).json({ error: error.details[0].message });
      }

      const touristData = {
        id: uuidv4(),
        ...value,
        status: 'active',
        created_at: new Date().toISOString(),
        visit_start: value.itinerary.startDate,
        visit_end: value.itinerary.endDate
      };

      // Create tourist record in database
      const tourist = await database.createTourist(touristData);

      // Generate Solana wallet and mint tourist ID token
      const walletKeypair = require('@solana/web3.js').Keypair.generate();
      const blockchainRecord = await solanaClient.mintTouristId(
        walletKeypair.publicKey.toString(),
        {
          touristId: tourist.id,
          name: tourist.name,
          validUntil: tourist.visit_end
        }
      );

      // Store blockchain information
      await database.updateTourist(tourist.id, {
        blockchain_wallet: walletKeypair.publicKey.toString(),
        blockchain_token_account: blockchainRecord.tokenAccount,
        blockchain_mint: blockchainRecord.mintAddress
      });

      // Start anomaly detection monitoring
      await anomalyDetection.startMonitoring(tourist.id);

      logger.info(`Created new tourist ID: ${tourist.id}`);
      
      res.status(201).json({
        tourist: {
          id: tourist.id,
          name: tourist.name,
          status: tourist.status,
          validUntil: tourist.visit_end
        },
        blockchain: {
          wallet: walletKeypair.publicKey.toString(),
          tokenAccount: blockchainRecord.tokenAccount,
          privateKey: Array.from(walletKeypair.secretKey) // In production, this should be securely handled
        }
      });

    } catch (error) {
      logger.error('Failed to create tourist:', error);
      res.status(500).json({ error: 'Internal server error' });
    }
  }

  // Get tourist details
  async getTourist(req, res) {
    try {
      const { touristId } = req.params;
      const tourist = await database.getTourist(touristId);

      if (!tourist) {
        return res.status(404).json({ error: 'Tourist not found' });
      }

      // Verify blockchain token
      const tokenValid = await solanaClient.verifyTouristToken(tourist.blockchain_token_account);
      
      res.json({
        ...tourist,
        tokenValid
      });

    } catch (error) {
      logger.error('Failed to get tourist:', error);
      res.status(500).json({ error: 'Internal server error' });
    }
  }

  // Update tourist location
  async updateLocation(req, res) {
    try {
      const { touristId } = req.params;
      
      // Validate input
      const { error, value } = locationUpdateSchema.validate(req.body);
      if (error) {
        return res.status(400).json({ error: error.details[0].message });
      }

      // Verify tourist exists and is active
      const tourist = await database.getTourist(touristId);
      if (!tourist || tourist.status !== 'active') {
        return res.status(404).json({ error: 'Active tourist not found' });
      }

      // Process location update through anomaly detection
      await anomalyDetection.processLocationUpdate(touristId, value);

      res.json({ 
        message: 'Location updated successfully',
        timestamp: value.timestamp
      });

    } catch (error) {
      logger.error('Failed to update location:', error);
      res.status(500).json({ error: 'Internal server error' });
    }
  }

  // Get location history
  async getLocationHistory(req, res) {
    try {
      const { touristId } = req.params;
      const limit = parseInt(req.query.limit) || 100;

      const locationHistory = await database.getLocationHistory(touristId, limit);
      
      res.json({
        touristId,
        locationHistory,
        count: locationHistory.length
      });

    } catch (error) {
      logger.error('Failed to get location history:', error);
      res.status(500).json({ error: 'Internal server error' });
    }
  }

  // Activate emergency mode
  async activateEmergency(req, res) {
    try {
      const { touristId } = req.params;
      const { location, message } = req.body;

      const tourist = await database.getTourist(touristId);
      if (!tourist) {
        return res.status(404).json({ error: 'Tourist not found' });
      }

      // Create critical alert
      await anomalyDetection.createAlert(touristId, {
        type: 'emergency_activation',
        severity: 'critical',
        message: message || 'Tourist manually activated emergency mode',
        location
      });

      // Update tourist status
      await database.updateTourist(touristId, {
        status: 'emergency',
        emergency_activated_at: new Date().toISOString()
      });

      logger.critical(`Emergency activated for tourist: ${touristId}`);

      res.json({ 
        message: 'Emergency mode activated',
        emergencyId: uuidv4(),
        timestamp: new Date().toISOString()
      });

    } catch (error) {
      logger.error('Failed to activate emergency:', error);
      res.status(500).json({ error: 'Internal server error' });
    }
  }

  // Check out tourist (end visit)
  async checkoutTourist(req, res) {
    try {
      const { touristId } = req.params;

      const tourist = await database.getTourist(touristId);
      if (!tourist) {
        return res.status(404).json({ error: 'Tourist not found' });
      }

      // Update tourist status
      await database.updateTourist(touristId, {
        status: 'completed',
        checkout_at: new Date().toISOString()
      });

      // Stop monitoring
      await anomalyDetection.stopMonitoring(touristId);

      logger.info(`Tourist checked out: ${touristId}`);

      res.json({ 
        message: 'Tourist checked out successfully',
        checkoutTime: new Date().toISOString()
      });

    } catch (error) {
      logger.error('Failed to checkout tourist:', error);
      res.status(500).json({ error: 'Internal server error' });
    }
  }
}

module.exports = new TouristController();