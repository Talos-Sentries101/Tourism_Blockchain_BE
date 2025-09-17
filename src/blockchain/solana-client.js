const { Connection, PublicKey, Keypair, SystemProgram, Transaction } = require('@solana/web3.js');
const { TOKEN_PROGRAM_ID, createMint, getOrCreateAssociatedTokenAccount, mintTo } = require('@solana/spl-token');
const fs = require('fs');
const config = require('../config');
const logger = require('../utils/logger');

class SolanaClient {
  constructor() {
    this.connection = new Connection(config.solana.rpcUrl, 'confirmed');
    this.programId = new PublicKey(config.solana.programId);
    this.payer = null;
    this.touristIdMint = null;
    this.initialized = false;
  }

  async initialize() {
    try {
      // Load or create keypair for the payer account
      if (fs.existsSync(config.solana.keypairPath)) {
        const keypairData = JSON.parse(fs.readFileSync(config.solana.keypairPath, 'utf8'));
        this.payer = Keypair.fromSecretKey(new Uint8Array(keypairData));
      } else {
        this.payer = Keypair.generate();
        fs.writeFileSync(config.solana.keypairPath, JSON.stringify(Array.from(this.payer.secretKey)));
        logger.info('Generated new keypair for Solana client');
      }

      // Request airdrop for devnet (only for testing)
      if (config.solana.network === 'devnet') {
        const balance = await this.connection.getBalance(this.payer.publicKey);
        if (balance < 1000000000) { // Less than 1 SOL
          await this.connection.requestAirdrop(this.payer.publicKey, 2000000000); // 2 SOL
          await new Promise(resolve => setTimeout(resolve, 5000)); // Wait for confirmation
        }
      }

      this.initialized = true;
      logger.info('Solana client initialized successfully');
    } catch (error) {
      logger.error('Failed to initialize Solana client:', error);
      throw error;
    }
  }

  async createTouristIdMint() {
    if (!this.initialized) await this.initialize();
    
    try {
      this.touristIdMint = await createMint(
        this.connection,
        this.payer,
        this.payer.publicKey,
        null,
        0 // 0 decimals for NFT-like tokens
      );
      
      logger.info('Created tourist ID mint:', this.touristIdMint.toString());
      return this.touristIdMint;
    } catch (error) {
      logger.error('Failed to create tourist ID mint:', error);
      throw error;
    }
  }

  async mintTouristId(touristWallet, metadata) {
    if (!this.initialized) await this.initialize();
    if (!this.touristIdMint) await this.createTouristIdMint();

    try {
      const touristPublicKey = new PublicKey(touristWallet);
      
      // Get or create associated token account
      const tokenAccount = await getOrCreateAssociatedTokenAccount(
        this.connection,
        this.payer,
        this.touristIdMint,
        touristPublicKey
      );

      // Mint 1 token to the tourist's account
      const mintTx = await mintTo(
        this.connection,
        this.payer,
        this.touristIdMint,
        tokenAccount.address,
        this.payer.publicKey,
        1
      );

      logger.info('Minted tourist ID token:', mintTx);
      return {
        mintAddress: this.touristIdMint.toString(),
        tokenAccount: tokenAccount.address.toString(),
        transaction: mintTx,
        metadata
      };
    } catch (error) {
      logger.error('Failed to mint tourist ID:', error);
      throw error;
    }
  }

  async storeTouristData(touristId, data) {
    // In a real implementation, this would store data on-chain
    // For now, we'll simulate the blockchain storage and use off-chain storage
    try {
      const dataHash = require('crypto').createHash('sha256').update(JSON.stringify(data)).digest('hex');
      
      // This would be stored on-chain in a real Solana program
      const blockchainRecord = {
        touristId,
        dataHash,
        timestamp: Date.now(),
        blockHeight: await this.connection.getSlot()
      };

      logger.info('Stored tourist data on blockchain:', blockchainRecord);
      return blockchainRecord;
    } catch (error) {
      logger.error('Failed to store tourist data:', error);
      throw error;
    }
  }

  async verifyTouristToken(tokenAccount) {
    if (!this.initialized) await this.initialize();

    try {
      const tokenAccountInfo = await this.connection.getTokenAccountBalance(
        new PublicKey(tokenAccount)
      );

      return tokenAccountInfo.value.amount === '1' && 
             tokenAccountInfo.value.decimals === 0;
    } catch (error) {
      logger.error('Failed to verify tourist token:', error);
      return false;
    }
  }
}

module.exports = new SolanaClient();