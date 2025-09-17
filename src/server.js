const App = require('./app');
const logger = require('./utils/logger');

async function startServer() {
  try {
    const app = new App();
    await app.initialize();
    app.start();
  } catch (error) {
    logger.error('Failed to start server:', error);
    process.exit(1);
  }
}

// Start the server
startServer();