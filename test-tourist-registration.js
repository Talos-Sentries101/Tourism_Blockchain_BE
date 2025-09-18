const axios = require('axios');

// Test data for tourist "reddy"
const testTouristData = {
  name: "Reddy Kumar",
  email: "reddy.kumar@example.com",
  phone: "+919876543210",
  nationality: "IND",
  kycData: {
    kycType: "aadhaar",
    aadhaarNumber: "1234-5678-9012"
  },
  itinerary: {
    startDate: new Date().toISOString(),
    endDate: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(), // 7 days from now
    locations: [
      {
        name: "Gateway of India, Mumbai",
        latitude: 18.9220,
        longitude: 72.8347,
        plannedArrival: new Date(Date.now() + 1 * 24 * 60 * 60 * 1000).toISOString()
      },
      {
        name: "Marine Drive, Mumbai",
        latitude: 18.9434,
        longitude: 72.8234,
        plannedArrival: new Date(Date.now() + 2 * 24 * 60 * 60 * 1000).toISOString()
      },
      {
        name: "Elephanta Caves",
        latitude: 18.9633,
        longitude: 72.9315,
        plannedArrival: new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString()
      }
    ]
  },
  emergencyContacts: [
    {
      name: "Priya Kumar",
      relationship: "Wife",
      phone: "+919876543211",
      email: "priya.kumar@example.com"
    },
    {
      name: "Raj Kumar",
      relationship: "Brother",
      phone: "+919876543212",
      email: "raj.kumar@example.com"
    }
  ]
};

async function testTouristRegistration() {
  try {
    console.log('🚀 Starting tourist registration test...');
    console.log('📝 Tourist Data:', JSON.stringify(testTouristData, null, 2));

    // Register the tourist
    console.log('\n📡 Sending registration request...');
    const response = await axios.post('http://localhost:5000/api/tourists/register', testTouristData, {
      headers: {
        'Content-Type': 'application/json'
      }
    });

    console.log('✅ Tourist registered successfully!');
    console.log('🆔 Tourist ID:', response.data.tourist.id);
    console.log('👤 Name:', response.data.tourist.name);
    console.log('📅 Valid Until:', response.data.tourist.validUntil);
    
    console.log('\n🔗 Blockchain Information:');
    console.log('💳 Wallet Address:', response.data.blockchain.wallet);
    console.log('🪙 Token Account:', response.data.blockchain.tokenAccount);
    console.log('🔐 Private Key Length:', response.data.blockchain.privateKey.length, 'bytes');

    // Test location update
    const touristId = response.data.tourist.id;
    console.log('\n📍 Testing location update...');
    
    const locationUpdate = {
      latitude: 18.9220,
      longitude: 72.8347,
      accuracy: 10,
      metadata: {
        source: 'test',
        batteryLevel: 85
      }
    };

    const locationResponse = await axios.post(
      `http://localhost:5000/api/tourists/${touristId}/location`,
      locationUpdate,
      {
        headers: {
          'Content-Type': 'application/json'
        }
      }
    );

    console.log('✅ Location updated successfully!');
    console.log('⏰ Timestamp:', locationResponse.data.timestamp);

    // Get tourist details
    console.log('\n🔍 Fetching tourist details...');
    const detailsResponse = await axios.get(`http://localhost:5000/api/tourists/${touristId}`);
    
    console.log('✅ Tourist details retrieved!');
    console.log('🔒 Token Valid:', detailsResponse.data.tokenValid);
    console.log('📊 Status:', detailsResponse.data.status);
    console.log('📧 Email:', detailsResponse.data.email);
    console.log('🌍 Nationality:', detailsResponse.data.nationality);

    // Get location history
    console.log('\n📈 Fetching location history...');
    const historyResponse = await axios.get(`http://localhost:5000/api/tourists/${touristId}/location-history`);
    
    console.log('✅ Location history retrieved!');
    console.log('📍 Location Records:', historyResponse.data.count);
    if (historyResponse.data.locationHistory.length > 0) {
      const lastLocation = historyResponse.data.locationHistory[0];
      console.log('🗺️ Last Location:', `${lastLocation.latitude}, ${lastLocation.longitude}`);
      console.log('⏰ Last Update:', lastLocation.timestamp);
    }

    console.log('\n🎉 All tests completed successfully!');
    console.log('💾 Tourist "reddy" has been registered and stored on Solana blockchain');
    
    return {
      success: true,
      touristId,
      blockchainWallet: response.data.blockchain.wallet,
      tokenAccount: response.data.blockchain.tokenAccount
    };

  } catch (error) {
    console.error('❌ Test failed:', error.message);
    
    if (error.response) {
      console.error('📄 Response Status:', error.response.status);
      console.error('📝 Response Data:', JSON.stringify(error.response.data, null, 2));
    }
    
    return {
      success: false,
      error: error.message
    };
  }
}

// Run the test
testTouristRegistration()
  .then(result => {
    if (result.success) {
      console.log('\n🏆 TEST SUMMARY:');
      console.log('✅ Tourist Registration: SUCCESS');
      console.log('✅ Blockchain Integration: SUCCESS');
      console.log('✅ Location Tracking: SUCCESS');
      console.log('✅ Data Retrieval: SUCCESS');
      console.log(`\n🆔 Tourist ID: ${result.touristId}`);
      console.log(`💳 Blockchain Wallet: ${result.blockchainWallet}`);
      console.log(`🪙 Token Account: ${result.tokenAccount}`);
    } else {
      console.log('\n💥 TEST FAILED');
      console.log('❌ Error:', result.error);
    }
  })
  .catch(error => {
    console.error('💥 Unexpected error:', error);
  });