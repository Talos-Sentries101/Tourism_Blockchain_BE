const { createClient } = require('@supabase/supabase-js');
const config = require('../config');
const logger = require('../utils/logger');

class Database {
  constructor() {
    this.supabase = createClient(
      config.supabase.url,
      config.supabase.serviceKey
    );
  }

  // Tourist Management
  async createTourist(touristData) {
    try {
      const { data, error } = await this.supabase
        .from('tourists')
        .insert([touristData])
        .select()
        .single();

      if (error) throw error;
      return data;
    } catch (error) {
      logger.error('Database: Failed to create tourist:', error);
      throw error;
    }
  }

  async getTourist(touristId) {
    try {
      const { data, error } = await this.supabase
        .from('tourists')
        .select(`
          *,
          itinerary (*),
          emergency_contacts (*),
          location_history (*)
        `)
        .eq('id', touristId)
        .single();

      if (error) throw error;
      return data;
    } catch (error) {
      logger.error('Database: Failed to get tourist:', error);
      throw error;
    }
  }

  async updateTourist(touristId, updateData) {
    try {
      const { data, error } = await this.supabase
        .from('tourists')
        .update(updateData)
        .eq('id', touristId)
        .select()
        .single();

      if (error) throw error;
      return data;
    } catch (error) {
      logger.error('Database: Failed to update tourist:', error);
      throw error;
    }
  }

  // Location Tracking
  async addLocationUpdate(locationData) {
    try {
      const { data, error } = await this.supabase
        .from('location_history')
        .insert([locationData])
        .select()
        .single();

      if (error) throw error;
      return data;
    } catch (error) {
      logger.error('Database: Failed to add location update:', error);
      throw error;
    }
  }

  async getLocationHistory(touristId, limit = 100) {
    try {
      const { data, error } = await this.supabase
        .from('location_history')
        .select('*')
        .eq('tourist_id', touristId)
        .order('timestamp', { ascending: false })
        .limit(limit);

      if (error) throw error;
      return data;
    } catch (error) {
      logger.error('Database: Failed to get location history:', error);
      throw error;
    }
  }

  // Alert Management
  async createAlert(alertData) {
    try {
      const { data, error } = await this.supabase
        .from('alerts')
        .insert([alertData])
        .select()
        .single();

      if (error) throw error;
      return data;
    } catch (error) {
      logger.error('Database: Failed to create alert:', error);
      throw error;
    }
  }

  async getActiveAlerts() {
    try {
      const { data, error } = await this.supabase
        .from('alerts')
        .select(`
          *,
          tourist:tourists (*)
        `)
        .eq('status', 'active')
        .order('created_at', { ascending: false });

      if (error) throw error;
      return data;
    } catch (error) {
      logger.error('Database: Failed to get active alerts:', error);
      throw error;
    }
  }

  // Dashboard Queries
  async getTouristClusters() {
    try {
      const { data, error } = await this.supabase
        .rpc('get_tourist_clusters');

      if (error) throw error;
      return data;
    } catch (error) {
      logger.error('Database: Failed to get tourist clusters:', error);
      throw error;
    }
  }

  async getHighRiskZones() {
    try {
      const { data, error } = await this.supabase
        .from('high_risk_zones')
        .select('*')
        .eq('is_active', true);

      if (error) throw error;
      return data;
    } catch (error) {
      logger.error('Database: Failed to get high risk zones:', error);
      throw error;
    }
  }

  async getDashboardStats() {
    try {
      const [tourists, activeAlerts, recentLocations] = await Promise.all([
        this.supabase.from('tourists').select('count', { count: 'exact', head: true }),
        this.supabase.from('alerts').select('count', { count: 'exact', head: true }).eq('status', 'active'),
        this.supabase.from('location_history').select('count', { count: 'exact', head: true })
          .gte('timestamp', new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString())
      ]);

      return {
        totalTourists: tourists.count,
        activeAlerts: activeAlerts.count,
        recentLocationUpdates: recentLocations.count
      };
    } catch (error) {
      logger.error('Database: Failed to get dashboard stats:', error);
      throw error;
    }
  }
}

module.exports = new Database();