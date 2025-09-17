/*
  # Digital Tourist ID Platform Database Schema

  1. New Tables
    - `tourists` - Core tourist information and blockchain references
    - `location_history` - GPS tracking data with timestamps  
    - `alerts` - Security alerts and anomaly detections
    - `itinerary` - Planned tourist routes and schedules
    - `emergency_contacts` - Emergency contact information
    - `high_risk_zones` - Predefined dangerous areas

  2. Security
    - Enable RLS on all tables
    - Add policies for role-based access control
    - Tourism department and police access policies

  3. Functions
    - Tourist clustering for heat maps
    - Location-based queries
    - Alert management
*/

-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Create tourists table
CREATE TABLE IF NOT EXISTS tourists (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  name text NOT NULL,
  email text UNIQUE NOT NULL,
  phone text NOT NULL,
  nationality text NOT NULL,
  kyc_data jsonb NOT NULL DEFAULT '{}',
  blockchain_wallet text UNIQUE,
  blockchain_token_account text UNIQUE,
  blockchain_mint text,
  status text DEFAULT 'active' CHECK (status IN ('active', 'emergency', 'completed', 'expired')),
  visit_start timestamptz NOT NULL,
  visit_end timestamptz NOT NULL,
  emergency_activated_at timestamptz,
  checkout_at timestamptz,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

-- Create location_history table
CREATE TABLE IF NOT EXISTS location_history (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  tourist_id uuid REFERENCES tourists(id) ON DELETE CASCADE,
  latitude decimal(10,8) NOT NULL,
  longitude decimal(11,8) NOT NULL,
  accuracy decimal,
  timestamp timestamptz DEFAULT now(),
  metadata jsonb DEFAULT '{}'
);

-- Create alerts table  
CREATE TABLE IF NOT EXISTS alerts (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  tourist_id uuid REFERENCES tourists(id) ON DELETE CASCADE,
  alert_type text NOT NULL,
  severity text DEFAULT 'medium' CHECK (severity IN ('low', 'medium', 'high', 'critical')),
  message text NOT NULL,
  location_lat decimal(10,8),
  location_lng decimal(11,8),
  metadata jsonb DEFAULT '{}',
  status text DEFAULT 'active' CHECK (status IN ('active', 'acknowledged', 'resolved')),
  acknowledged_by text,
  acknowledged_at timestamptz,
  resolved_at timestamptz,
  created_at timestamptz DEFAULT now()
);

-- Create itinerary table
CREATE TABLE IF NOT EXISTS itinerary (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  tourist_id uuid REFERENCES tourists(id) ON DELETE CASCADE,
  location_name text NOT NULL,
  latitude decimal(10,8) NOT NULL,
  longitude decimal(11,8) NOT NULL,
  planned_arrival timestamptz NOT NULL,
  planned_departure timestamptz,
  actual_arrival timestamptz,
  actual_departure timestamptz,
  order_index integer DEFAULT 0,
  created_at timestamptz DEFAULT now()
);

-- Create emergency_contacts table
CREATE TABLE IF NOT EXISTS emergency_contacts (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  tourist_id uuid REFERENCES tourists(id) ON DELETE CASCADE,
  name text NOT NULL,
  relationship text NOT NULL,
  phone text NOT NULL,
  email text,
  is_primary boolean DEFAULT false,
  created_at timestamptz DEFAULT now()
);

-- Create high_risk_zones table
CREATE TABLE IF NOT EXISTS high_risk_zones (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  name text NOT NULL,
  description text,
  geometry_type text DEFAULT 'circle' CHECK (geometry_type IN ('circle', 'polygon')),
  center_lat decimal(10,8),
  center_lng decimal(11,8),
  radius decimal, -- in meters, for circle type
  polygon_coords jsonb, -- array of [lat, lng] points for polygon type  
  risk_level text DEFAULT 'medium' CHECK (risk_level IN ('low', 'medium', 'high', 'critical')),
  is_active boolean DEFAULT true,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

-- Create user roles table for authentication
CREATE TABLE IF NOT EXISTS user_roles (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id uuid NOT NULL,
  email text UNIQUE NOT NULL,
  role text DEFAULT 'viewer' CHECK (role IN ('admin', 'tourism_dept', 'police', 'viewer')),
  permissions jsonb DEFAULT '{}',
  is_active boolean DEFAULT true,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

-- Add indexes for better performance
CREATE INDEX IF NOT EXISTS idx_tourists_status ON tourists(status);
CREATE INDEX IF NOT EXISTS idx_tourists_visit_dates ON tourists(visit_start, visit_end);
CREATE INDEX IF NOT EXISTS idx_tourists_blockchain_wallet ON tourists(blockchain_wallet);

CREATE INDEX IF NOT EXISTS idx_location_history_tourist_id ON location_history(tourist_id);
CREATE INDEX IF NOT EXISTS idx_location_history_timestamp ON location_history(timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_location_history_coords ON location_history(latitude, longitude);

CREATE INDEX IF NOT EXISTS idx_alerts_tourist_id ON alerts(tourist_id);
CREATE INDEX IF NOT EXISTS idx_alerts_status ON alerts(status);
CREATE INDEX IF NOT EXISTS idx_alerts_severity ON alerts(severity);
CREATE INDEX IF NOT EXISTS idx_alerts_created_at ON alerts(created_at DESC);

CREATE INDEX IF NOT EXISTS idx_itinerary_tourist_id ON itinerary(tourist_id);
CREATE INDEX IF NOT EXISTS idx_itinerary_order ON itinerary(tourist_id, order_index);

CREATE INDEX IF NOT EXISTS idx_emergency_contacts_tourist_id ON emergency_contacts(tourist_id);

CREATE INDEX IF NOT EXISTS idx_high_risk_zones_active ON high_risk_zones(is_active);

-- Enable Row Level Security
ALTER TABLE tourists ENABLE ROW LEVEL SECURITY;
ALTER TABLE location_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE alerts ENABLE ROW LEVEL SECURITY;
ALTER TABLE itinerary ENABLE ROW LEVEL SECURITY;
ALTER TABLE emergency_contacts ENABLE ROW LEVEL SECURITY;
ALTER TABLE high_risk_zones ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_roles ENABLE ROW LEVEL SECURITY;

-- RLS Policies for tourists table
CREATE POLICY "Tourism dept and police can view all tourists"
  ON tourists FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM user_roles 
      WHERE user_id = auth.uid() 
      AND role IN ('admin', 'tourism_dept', 'police')
      AND is_active = true
    )
  );

CREATE POLICY "Admin and tourism dept can manage tourists"
  ON tourists FOR ALL
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM user_roles 
      WHERE user_id = auth.uid() 
      AND role IN ('admin', 'tourism_dept')
      AND is_active = true
    )
  );

-- RLS Policies for location_history table
CREATE POLICY "Authorized users can view location history"
  ON location_history FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM user_roles 
      WHERE user_id = auth.uid() 
      AND role IN ('admin', 'tourism_dept', 'police')
      AND is_active = true
    )
  );

CREATE POLICY "Tourism dept can add location updates"
  ON location_history FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM user_roles 
      WHERE user_id = auth.uid() 
      AND role IN ('admin', 'tourism_dept')
      AND is_active = true
    )
  );

-- RLS Policies for alerts table
CREATE POLICY "All authorized users can view alerts"
  ON alerts FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM user_roles 
      WHERE user_id = auth.uid() 
      AND role IN ('admin', 'tourism_dept', 'police')
      AND is_active = true
    )
  );

CREATE POLICY "System can create alerts"
  ON alerts FOR INSERT
  TO authenticated
  WITH CHECK (true);

CREATE POLICY "Authorized users can update alerts"
  ON alerts FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM user_roles 
      WHERE user_id = auth.uid() 
      AND role IN ('admin', 'tourism_dept', 'police')
      AND is_active = true
    )
  );

-- RLS Policies for itinerary table
CREATE POLICY "Authorized users can view itinerary"
  ON itinerary FOR ALL
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM user_roles 
      WHERE user_id = auth.uid() 
      AND role IN ('admin', 'tourism_dept', 'police')
      AND is_active = true
    )
  );

-- RLS Policies for emergency_contacts table
CREATE POLICY "Authorized users can view emergency contacts"
  ON emergency_contacts FOR ALL
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM user_roles 
      WHERE user_id = auth.uid() 
      AND role IN ('admin', 'tourism_dept', 'police')
      AND is_active = true
    )
  );

-- RLS Policies for high_risk_zones table
CREATE POLICY "All authorized users can view high risk zones"
  ON high_risk_zones FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM user_roles 
      WHERE user_id = auth.uid() 
      AND is_active = true
    )
  );

CREATE POLICY "Admin and tourism dept can manage high risk zones"
  ON high_risk_zones FOR ALL
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM user_roles 
      WHERE user_id = auth.uid() 
      AND role IN ('admin', 'tourism_dept')
      AND is_active = true
    )
  );

-- RLS Policies for user_roles table
CREATE POLICY "Users can view their own role"
  ON user_roles FOR SELECT
  TO authenticated
  USING (user_id = auth.uid());

CREATE POLICY "Admin can manage all user roles"
  ON user_roles FOR ALL
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM user_roles 
      WHERE user_id = auth.uid() 
      AND role = 'admin'
      AND is_active = true
    )
  );

-- Function to get tourist clusters for heat map
CREATE OR REPLACE FUNCTION get_tourist_clusters()
RETURNS TABLE(
  cluster_lat decimal,
  cluster_lng decimal,
  tourist_count bigint,
  last_updated timestamptz
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    ROUND(lh.latitude, 3) as cluster_lat,
    ROUND(lh.longitude, 3) as cluster_lng,
    COUNT(DISTINCT lh.tourist_id) as tourist_count,
    MAX(lh.timestamp) as last_updated
  FROM location_history lh
  INNER JOIN tourists t ON lh.tourist_id = t.id
  WHERE t.status = 'active'
    AND lh.timestamp > NOW() - INTERVAL '6 hours'
  GROUP BY ROUND(lh.latitude, 3), ROUND(lh.longitude, 3)
  HAVING COUNT(DISTINCT lh.tourist_id) > 0
  ORDER BY tourist_count DESC;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to update tourist updated_at timestamp
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Triggers for updated_at columns
CREATE TRIGGER update_tourists_updated_at
  BEFORE UPDATE ON tourists
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_high_risk_zones_updated_at
  BEFORE UPDATE ON high_risk_zones
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_user_roles_updated_at
  BEFORE UPDATE ON user_roles
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- Insert some sample high-risk zones (you can modify these based on actual locations)
INSERT INTO high_risk_zones (name, description, geometry_type, center_lat, center_lng, radius, risk_level) VALUES
('Airport Restricted Zone', 'High security area around airport', 'circle', 28.5665, 77.1031, 2000, 'high'),
('Border Area', 'Sensitive border region', 'circle', 32.3617, 75.0854, 5000, 'critical'),
('Construction Zone', 'Active construction area', 'circle', 28.7041, 77.1025, 1000, 'medium')
ON CONFLICT DO NOTHING;

-- Insert sample user roles (you should change these in production)
INSERT INTO user_roles (user_id, email, role, is_active) VALUES
('00000000-0000-0000-0000-000000000001', 'admin@tourism.gov', 'admin', true),
('00000000-0000-0000-0000-000000000002', 'tourism@dept.gov', 'tourism_dept', true),
('00000000-0000-0000-0000-000000000003', 'police@dept.gov', 'police', true)
ON CONFLICT (email) DO NOTHING;