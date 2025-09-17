const express = require('express');
const http = require('http');
const cors = require('cors');
const helmet = require('helmet');
const compression = require('compression');
const morgan = require('morgan');
const config = require('./config');
const logger = require('./utils/logger');

// Import routes
const touristRoutes = require('./routes/tourist-routes');
const dashboardRoutes = require('./routes/dashboard-routes');

// Import services
const solanaClient = require('./blockchain/solana-client');
const anomalyDetection = require('./services/anomaly-detection');
const RealtimeServer = require('./websocket/realtime-server');

class App {
  constructor() {
    this.app = express();
    this.server = http.createServer(this.app);
    this.realtimeServer = null;
    this.setupMiddleware();
    this.setupRoutes();
    this.setupErrorHandling();
  }

  setupMiddleware() {
    // Security middleware
    this.app.use(helmet());
    
    // CORS configuration
    this.app.use(cors({
      origin: process.env.ALLOWED_ORIGINS?.split(',') || '*',
      credentials: true
    }));

    // Compression and logging
    this.app.use(compression());
    this.app.use(morgan('combined', {
      stream: {
        write: (message) => logger.info(message.trim())
      }
    }));

    // Body parsing
    this.app.use(express.json({ limit: '10mb' }));
    this.app.use(express.urlencoded({ extended: true, limit: '10mb' }));

    // Request logging for debugging
    this.app.use((req, res, next) => {
      req.startTime = Date.now();
      next();
    });
  }

  setupRoutes() {
    // Health check endpoint
    this.app.get('/health', (req, res) => {
      res.json({
        status: 'healthy',
        timestamp: new Date().toISOString(),
        uptime: process.uptime(),
        version: process.env.npm_package_version || '1.0.0'
      });
    });

    // API routes
    this.app.use('/api/tourists', touristRoutes);
    this.app.use('/api/dashboard', dashboardRoutes);

    // Root endpoint
    this.app.get('/', (req, res) => {
      res.json({
        name: 'Digital Tourist ID Generation Platform',
        version: '1.0.0',
        description: 'Solana blockchain-based tourist tracking and safety system',
        endpoints: {
          tourists: '/api/tourists',
          dashboard: '/api/dashboard',
          health: '/health'
        }
      });
    });

    // 404 handler
    this.app.use('*', (req, res) => {
      res.status(404).json({
        error: 'Endpoint not found',
        method: req.method,
        path: req.originalUrl
      });
    });
  }

  setupErrorHandling() {
    // Global error handler
    this.app.use((error, req, res, next) => {
      const duration = Date.now() - req.startTime;
      
      logger.error('Request failed:', {
        error: error.message,
        stack: error.stack,
        method: req.method,
        path: req.originalUrl,
        duration: `${duration}ms`,
        ip: req.ip,
        userAgent: req.get('User-Agent')
      });

      res.status(error.status || 500).json({
        error: config.nodeEnv === 'production' ? 'Internal server error' : error.message,
        requestId: req.id
      });
    });

    // Process error handlers
    process.on('uncaughtException', (error) => {
      logger.error('Uncaught Exception:', error);
      process.exit(1);
    });

    process.on('unhandledRejection', (reason, promise) => {
      logger.error('Unhandled Rejection at:', promise, 'reason:', reason);
      process.exit(1);
    });

    process.on('SIGINT', () => {
      logger.info('Received SIGINT. Graceful shutdown initiated.');
      this.gracefulShutdown();
    });

    process.on('SIGTERM', () => {
      logger.info('Received SIGTERM. Graceful shutdown initiated.');
      this.gracefulShutdown();
    });
  }

  async initialize() {
    try {
      // Initialize Solana client
      await solanaClient.initialize();
      logger.info('Solana client initialized');

      // Initialize realtime server
      this.realtimeServer = new RealtimeServer(this.server);
      logger.info('Realtime WebSocket server initialized');

      // Start anomaly detection service
      anomalyDetection.startPeriodicChecks();
      logger.info('Anomaly detection service started');

      logger.info('Application initialized successfully');
    } catch (error) {
      logger.error('Failed to initialize application:', error);
      throw error;
    }
  }

  start() {
    const port = config.port;
    
    this.server.listen(port, () => {
      logger.info(`Server running on port ${port} in ${config.nodeEnv} mode`);
      console.log(`🚀 Digital Tourist ID Platform is running on http://localhost:${port}`);
    });
  }

  gracefulShutdown() {
    logger.info('Starting graceful shutdown...');
    
    this.server.close(() => {
      logger.info('HTTP server closed');
      
      // Close WebSocket connections
      if (this.realtimeServer) {
        this.realtimeServer.wss.close(() => {
          logger.info('WebSocket server closed');
          process.exit(0);
        });
      } else {
        process.exit(0);
      }
    });
  }

  getRealtimeServer() {
    return this.realtimeServer;
  }
}

module.exports = App;