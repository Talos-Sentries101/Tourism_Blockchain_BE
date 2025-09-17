const database = require('../database/supabase');
const logger = require('../utils/logger');

class DashboardController {
  // Get dashboard overview statistics
  async getDashboardStats(req, res) {
    try {
      const stats = await database.getDashboardStats();
      
      res.json({
        ...stats,
        lastUpdated: new Date().toISOString()
      });

    } catch (error) {
      logger.error('Failed to get dashboard stats:', error);
      res.status(500).json({ error: 'Internal server error' });
    }
  }

  // Get tourist clusters for heat map
  async getTouristClusters(req, res) {
    try {
      const clusters = await database.getTouristClusters();
      
      res.json({
        clusters,
        timestamp: new Date().toISOString()
      });

    } catch (error) {
      logger.error('Failed to get tourist clusters:', error);
      res.status(500).json({ error: 'Internal server error' });
    }
  }

  // Get high-risk zones
  async getHighRiskZones(req, res) {
    try {
      const zones = await database.getHighRiskZones();
      
      res.json({
        zones,
        count: zones.length
      });

    } catch (error) {
      logger.error('Failed to get high-risk zones:', error);
      res.status(500).json({ error: 'Internal server error' });
    }
  }

  // Get active alerts
  async getActiveAlerts(req, res) {
    try {
      const alerts = await database.getActiveAlerts();
      
      // Group alerts by severity
      const alertsBySeverity = {
        critical: alerts.filter(a => a.severity === 'critical'),
        high: alerts.filter(a => a.severity === 'high'),
        medium: alerts.filter(a => a.severity === 'medium'),
        low: alerts.filter(a => a.severity === 'low')
      };

      res.json({
        alerts,
        alertsBySeverity,
        totalCount: alerts.length
      });

    } catch (error) {
      logger.error('Failed to get active alerts:', error);
      res.status(500).json({ error: 'Internal server error' });
    }
  }

  // Get real-time tourist locations
  async getRealTimeLocations(req, res) {
    try {
      const { data, error } = await database.supabase
        .from('tourists')
        .select(`
          id, name, status,
          location_history!inner (
            latitude, longitude, timestamp
          )
        `)
        .eq('status', 'active')
        .order('timestamp', { foreignTable: 'location_history', ascending: false })
        .limit(1, { foreignTable: 'location_history' });

      if (error) throw error;

      const locations = data.map(tourist => ({
        touristId: tourist.id,
        name: tourist.name,
        status: tourist.status,
        location: tourist.location_history[0] || null
      }));

      res.json({
        locations,
        count: locations.length,
        timestamp: new Date().toISOString()
      });

    } catch (error) {
      logger.error('Failed to get real-time locations:', error);
      res.status(500).json({ error: 'Internal server error' });
    }
  }

  // Search tourists
  async searchTourists(req, res) {
    try {
      const { 
        query, 
        status, 
        nationality, 
        dateFrom, 
        dateTo, 
        page = 1, 
        limit = 20 
      } = req.query;

      let dbQuery = database.supabase
        .from('tourists')
        .select(`
          id, name, email, phone, nationality, status,
          created_at, visit_start, visit_end,
          emergency_contacts (name, relationship, phone)
        `)
        .order('created_at', { ascending: false });

      // Apply filters
      if (query) {
        dbQuery = dbQuery.or(`name.ilike.%${query}%,email.ilike.%${query}%,phone.ilike.%${query}%`);
      }
      
      if (status) {
        dbQuery = dbQuery.eq('status', status);
      }
      
      if (nationality) {
        dbQuery = dbQuery.eq('nationality', nationality);
      }
      
      if (dateFrom) {
        dbQuery = dbQuery.gte('created_at', dateFrom);
      }
      
      if (dateTo) {
        dbQuery = dbQuery.lte('created_at', dateTo);
      }

      // Pagination
      const offset = (page - 1) * limit;
      dbQuery = dbQuery.range(offset, offset + limit - 1);

      const { data, error, count } = await dbQuery;
      
      if (error) throw error;

      res.json({
        tourists: data,
        pagination: {
          page: parseInt(page),
          limit: parseInt(limit),
          total: count,
          pages: Math.ceil(count / limit)
        }
      });

    } catch (error) {
      logger.error('Failed to search tourists:', error);
      res.status(500).json({ error: 'Internal server error' });
    }
  }
}

module.exports = new DashboardController();