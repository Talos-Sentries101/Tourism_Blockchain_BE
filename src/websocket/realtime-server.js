const WebSocket = require('ws');
const logger = require('../utils/logger');
const database = require('../database/supabase');

class RealtimeServer {
  constructor(server) {
    this.wss = new WebSocket.Server({ server });
    this.clients = new Map(); // clientId -> { ws, subscriptions }
    this.setupWebSocketServer();
  }

  setupWebSocketServer() {
    this.wss.on('connection', (ws, req) => {
      const clientId = this.generateClientId();
      logger.info(`WebSocket client connected: ${clientId}`);

      this.clients.set(clientId, {
        ws,
        subscriptions: new Set(),
        lastPing: Date.now()
      });

      ws.on('message', (message) => {
        try {
          const data = JSON.parse(message.toString());
          this.handleMessage(clientId, data);
        } catch (error) {
          logger.error('Invalid WebSocket message:', error);
          ws.send(JSON.stringify({ error: 'Invalid message format' }));
        }
      });

      ws.on('close', () => {
        logger.info(`WebSocket client disconnected: ${clientId}`);
        this.clients.delete(clientId);
      });

      ws.on('pong', () => {
        const client = this.clients.get(clientId);
        if (client) {
          client.lastPing = Date.now();
        }
      });

      // Send initial connection confirmation
      ws.send(JSON.stringify({
        type: 'connection',
        clientId,
        timestamp: new Date().toISOString()
      }));
    });

    // Start heartbeat to keep connections alive
    this.startHeartbeat();
    
    logger.info('WebSocket server initialized');
  }

  handleMessage(clientId, data) {
    const client = this.clients.get(clientId);
    if (!client) return;

    switch (data.type) {
      case 'subscribe':
        this.handleSubscription(clientId, data.channel);
        break;
        
      case 'unsubscribe':
        this.handleUnsubscription(clientId, data.channel);
        break;
        
      case 'ping':
        client.ws.send(JSON.stringify({ type: 'pong', timestamp: Date.now() }));
        break;
        
      default:
        logger.warn(`Unknown message type: ${data.type}`);
    }
  }

  handleSubscription(clientId, channel) {
    const client = this.clients.get(clientId);
    if (!client) return;

    client.subscriptions.add(channel);
    client.ws.send(JSON.stringify({
      type: 'subscribed',
      channel,
      timestamp: new Date().toISOString()
    }));

    logger.info(`Client ${clientId} subscribed to ${channel}`);
  }

  handleUnsubscription(clientId, channel) {
    const client = this.clients.get(clientId);
    if (!client) return;

    client.subscriptions.delete(channel);
    client.ws.send(JSON.stringify({
      type: 'unsubscribed',
      channel,
      timestamp: new Date().toISOString()
    }));

    logger.info(`Client ${clientId} unsubscribed from ${channel}`);
  }

  // Broadcast to all clients subscribed to a channel
  broadcast(channel, data) {
    const message = JSON.stringify({
      type: 'broadcast',
      channel,
      data,
      timestamp: new Date().toISOString()
    });

    for (const [clientId, client] of this.clients) {
      if (client.subscriptions.has(channel) && client.ws.readyState === WebSocket.OPEN) {
        try {
          client.ws.send(message);
        } catch (error) {
          logger.error(`Failed to send message to client ${clientId}:`, error);
        }
      }
    }
  }

  // Send location updates to dashboard clients
  broadcastLocationUpdate(touristId, locationData) {
    this.broadcast('location_updates', {
      touristId,
      location: locationData
    });
  }

  // Send alert notifications to dashboard clients
  broadcastAlert(alert) {
    this.broadcast('alerts', alert);
  }

  // Send tourist status updates
  broadcastTouristUpdate(touristId, update) {
    this.broadcast('tourist_updates', {
      touristId,
      update
    });
  }

  startHeartbeat() {
    setInterval(() => {
      const now = Date.now();
      const timeout = 30000; // 30 seconds

      for (const [clientId, client] of this.clients) {
        if (now - client.lastPing > timeout) {
          logger.info(`Removing inactive client: ${clientId}`);
          client.ws.terminate();
          this.clients.delete(clientId);
        } else if (client.ws.readyState === WebSocket.OPEN) {
          client.ws.ping();
        }
      }
    }, 15000); // Check every 15 seconds
  }

  generateClientId() {
    return `client_${Date.now()}_${Math.random().toString(36).substring(2, 15)}`;
  }

  getConnectedClientsCount() {
    return this.clients.size;
  }
}

module.exports = RealtimeServer;