# Digital Tourist ID Generation Platform

A secure blockchain-based system that issues digital IDs to tourists using Solana blockchain technology. The platform provides real-time tracking, anomaly detection, and emergency response capabilities for tourism safety.

## Features

### Core Functionality
- **Blockchain-based Digital IDs**: Unique Solana tokens for each tourist
- **KYC Integration**: Support for Aadhaar/Passport verification
- **Real-time Location Tracking**: GPS-based monitoring with anomaly detection
- **Emergency Response System**: Automatic alert generation and notification
- **Tourism Dashboard**: Real-time visualizations and heat maps

### Security Features
- **JWT-based Authentication**: Secure API access
- **Role-based Authorization**: Different access levels for tourism dept, police
- **Data Encryption**: Secure storage of sensitive information
- **Rate Limiting**: Protection against API abuse

### Monitoring Capabilities
- **Anomaly Detection**: Route deviation, inactivity, high-risk zones
- **Real-time Alerts**: Immediate notifications for emergencies
- **Location History**: Complete tracking records
- **WebSocket Integration**: Live updates for dashboard

## Tech Stack

- **Backend**: Node.js, Express.js
- **Blockchain**: Solana Web3.js, SPL Tokens
- **Database**: Supabase (PostgreSQL)
- **Real-time**: WebSockets
- **Authentication**: JWT
- **Logging**: Winston
- **Validation**: Joi

## Getting Started

### Prerequisites

- Node.js >= 18.0.0
- Supabase account
- Solana CLI (for mainnet deployment)

### Installation

1. Clone and setup:
```bash
git clone <repository>
cd digital-tourist-id-platform
npm install
```

2. Copy environment variables:
```bash
cp .env.example .env
```

3. Configure your environment variables in `.env`

4. Set up Supabase database (see Database Schema section)

5. Start the development server:
```bash
npm run dev
```

The server will start on `http://localhost:5000`

## API Endpoints

### Tourist Management
- `POST /api/tourists/register` - Register new tourist
- `GET /api/tourists/:id` - Get tourist details
- `POST /api/tourists/:id/location` - Update location
- `GET /api/tourists/:id/location-history` - Get location history
- `POST /api/tourists/:id/emergency` - Activate emergency mode
- `POST /api/tourists/:id/checkout` - Check out tourist

### Dashboard
- `GET /api/dashboard/stats` - Dashboard statistics
- `GET /api/dashboard/clusters` - Tourist clusters
- `GET /api/dashboard/alerts` - Active alerts
- `GET /api/dashboard/real-time-locations` - Live locations
- `GET /api/dashboard/search` - Search tourists

## Database Schema

The platform requires the following Supabase tables:

### tourists
- Core tourist information and blockchain references

### location_history
- GPS tracking data with timestamps

### alerts
- Security alerts and anomaly detections

### itinerary
- Planned tourist routes and schedules

### emergency_contacts
- Emergency contact information

### high_risk_zones
- Predefined dangerous areas

## Blockchain Integration

The platform uses Solana blockchain to:

1. **Mint Unique Tokens**: Each tourist receives an SPL token as digital ID
2. **Store Metadata**: Hash of tourist data stored on-chain
3. **Verify Identity**: Token ownership validates tourist identity
4. **Immutable Records**: Blockchain ensures tamper-proof records

## Anomaly Detection

The system monitors for:

- **Route Deviation**: >5km from planned route
- **Prolonged Inactivity**: >2 hours without movement
- **High-risk Zones**: Entry into dangerous areas
- **Emergency Signals**: Manual distress activation
- **Location Drop-offs**: Sudden GPS signal loss

## WebSocket Events

Real-time events for dashboard:

- `location_updates` - Tourist location changes
- `alerts` - New security alerts
- `tourist_updates` - Status changes

## Security Considerations

- All API endpoints require authentication
- Role-based access control for sensitive operations
- Rate limiting to prevent abuse
- Input validation and sanitization
- Secure token storage and transmission

## Deployment

### Development
```bash
npm run dev
```

### Production
```bash
npm start
```

### Environment Variables
Ensure all required environment variables are set for production deployment.

## Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Add tests if applicable
5. Submit a pull request

## License

MIT License - see LICENSE file for details.

## Support

For support and questions:
- Create an issue in the repository
- Contact the development team

---

**Note**: This platform handles sensitive personal and location data. Ensure compliance with local privacy laws and regulations when deploying.