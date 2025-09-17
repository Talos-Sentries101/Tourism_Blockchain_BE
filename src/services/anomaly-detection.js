const config = require('../config');
const database = require('../database/supabase');
const logger = require('../utils/logger');
const { calculateDistance, isPointInPolygon } = require('../utils/geo-utils');

class AnomalyDetectionService {
  constructor() {
    this.activeMonitoring = new Map(); // touristId -> monitoring data
  }

  async startMonitoring(touristId) {
    try {
      const tourist = await database.getTourist(touristId);
      if (!tourist) throw new Error('Tourist not found');

      this.activeMonitoring.set(touristId, {
        lastActivity: Date.now(),
        lastLocation: null,
        alertCooldown: new Map(),
        plannedRoute: tourist.itinerary?.locations || []
      });

      logger.info(`Started monitoring tourist: ${touristId}`);
    } catch (error) {
      logger.error('Failed to start monitoring:', error);
      throw error;
    }
  }

  async stopMonitoring(touristId) {
    this.activeMonitoring.delete(touristId);
    logger.info(`Stopped monitoring tourist: ${touristId}`);
  }

  async processLocationUpdate(touristId, locationData) {
    try {
      const monitoringData = this.activeMonitoring.get(touristId);
      if (!monitoringData) {
        await this.startMonitoring(touristId);
        return;
      }

      // Update last activity
      monitoringData.lastActivity = Date.now();
      monitoringData.lastLocation = locationData;

      // Store location in database
      await database.addLocationUpdate({
        tourist_id: touristId,
        latitude: locationData.latitude,
        longitude: locationData.longitude,
        accuracy: locationData.accuracy,
        timestamp: new Date().toISOString(),
        metadata: locationData.metadata || {}
      });

      // Check for anomalies
      await this.checkForAnomalies(touristId, locationData);

    } catch (error) {
      logger.error('Failed to process location update:', error);
      throw error;
    }
  }

  async checkForAnomalies(touristId, currentLocation) {
    const monitoringData = this.activeMonitoring.get(touristId);
    const alerts = [];

    try {
      // Check for route deviation
      if (monitoringData.plannedRoute.length > 0) {
        const deviation = this.checkRouteDeviation(currentLocation, monitoringData.plannedRoute);
        if (deviation.isDeviated && !this.isInCooldown(touristId, 'route_deviation')) {
          alerts.push({
            type: 'route_deviation',
            severity: 'medium',
            message: `Tourist has deviated ${deviation.distance}m from planned route`,
            location: currentLocation,
            metadata: { deviation }
          });
          this.setCooldown(touristId, 'route_deviation');
        }
      }

      // Check for high-risk zones
      const highRiskZones = await database.getHighRiskZones();
      for (const zone of highRiskZones) {
        if (this.isInHighRiskZone(currentLocation, zone)) {
          alerts.push({
            type: 'high_risk_zone',
            severity: 'high',
            message: `Tourist entered high-risk zone: ${zone.name}`,
            location: currentLocation,
            metadata: { zone }
          });
        }
      }

      // Check for emergency signal (if metadata contains distress flag)
      if (currentLocation.metadata?.distress === true) {
        alerts.push({
          type: 'distress_signal',
          severity: 'critical',
          message: 'Tourist activated emergency distress signal',
          location: currentLocation
        });
      }

      // Process any alerts found
      for (const alert of alerts) {
        await this.createAlert(touristId, alert);
      }

    } catch (error) {
      logger.error('Failed to check for anomalies:', error);
    }
  }

  async checkInactivity() {
    const inactiveThreshold = Date.now() - (config.anomalyDetection.inactivityThresholdMinutes * 60 * 1000);

    for (const [touristId, monitoringData] of this.activeMonitoring) {
      if (monitoringData.lastActivity < inactiveThreshold && 
          !this.isInCooldown(touristId, 'inactivity')) {
        
        await this.createAlert(touristId, {
          type: 'prolonged_inactivity',
          severity: 'medium',
          message: `Tourist has been inactive for over ${config.anomalyDetection.inactivityThresholdMinutes} minutes`,
          location: monitoringData.lastLocation
        });
        
        this.setCooldown(touristId, 'inactivity');
      }
    }
  }

  checkRouteDeviation(currentLocation, plannedRoute) {
    let minDistance = Infinity;
    
    for (const waypoint of plannedRoute) {
      const distance = calculateDistance(
        currentLocation.latitude,
        currentLocation.longitude,
        waypoint.latitude,
        waypoint.longitude
      );
      minDistance = Math.min(minDistance, distance);
    }

    return {
      isDeviated: minDistance > config.anomalyDetection.maxDeviationMeters,
      distance: Math.round(minDistance),
      nearestWaypoint: plannedRoute.find(wp => 
        calculateDistance(currentLocation.latitude, currentLocation.longitude, wp.latitude, wp.longitude) === minDistance
      )
    };
  }

  isInHighRiskZone(location, zone) {
    if (zone.geometry_type === 'circle') {
      const distance = calculateDistance(
        location.latitude,
        location.longitude,
        zone.center_lat,
        zone.center_lng
      );
      return distance <= zone.radius;
    } else if (zone.geometry_type === 'polygon') {
      return isPointInPolygon([location.latitude, location.longitude], zone.polygon_coords);
    }
    return false;
  }

  isInCooldown(touristId, alertType) {
    const monitoringData = this.activeMonitoring.get(touristId);
    if (!monitoringData) return false;

    const lastAlert = monitoringData.alertCooldown.get(alertType);
    if (!lastAlert) return false;

    const cooldownPeriod = config.anomalyDetection.alertCooldownMinutes * 60 * 1000;
    return Date.now() - lastAlert < cooldownPeriod;
  }

  setCooldown(touristId, alertType) {
    const monitoringData = this.activeMonitoring.get(touristId);
    if (monitoringData) {
      monitoringData.alertCooldown.set(alertType, Date.now());
    }
  }

  async createAlert(touristId, alertData) {
    try {
      const alert = await database.createAlert({
        tourist_id: touristId,
        alert_type: alertData.type,
        severity: alertData.severity,
        message: alertData.message,
        location_lat: alertData.location?.latitude,
        location_lng: alertData.location?.longitude,
        metadata: alertData.metadata || {},
        status: 'active',
        created_at: new Date().toISOString()
      });

      logger.warn(`Alert created: ${alertData.type} for tourist ${touristId}`);
      
      // Trigger notifications
      await this.notifyAuthorities(touristId, alert);
      
      return alert;
    } catch (error) {
      logger.error('Failed to create alert:', error);
      throw error;
    }
  }

  async notifyAuthorities(touristId, alert) {
    try {
      const tourist = await database.getTourist(touristId);
      
      // Send notifications based on severity
      if (alert.severity === 'critical') {
        // Immediate notification to police and emergency services
        logger.critical(`CRITICAL ALERT: ${alert.message} - Tourist: ${tourist.name}`);
      } else if (alert.severity === 'high') {
        // Notification to tourism department
        logger.warn(`HIGH ALERT: ${alert.message} - Tourist: ${tourist.name}`);
      }

      // In a real implementation, this would send SMS, email, or push notifications
    } catch (error) {
      logger.error('Failed to notify authorities:', error);
    }
  }

  // Start periodic inactivity checks
  startPeriodicChecks() {
    setInterval(() => {
      this.checkInactivity();
    }, 5 * 60 * 1000); // Check every 5 minutes

    logger.info('Started periodic anomaly detection checks');
  }
}

module.exports = new AnomalyDetectionService();