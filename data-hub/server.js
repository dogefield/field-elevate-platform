import Fastify from 'fastify';
import { createClient } from 'redis';
import axios from 'axios';

// Import Field Elevate types for IntelliSense and type checking
/** @typedef {import('@field-elevate/shared-types').Trade} Trade */
/** @typedef {import('@field-elevate/shared-types').TradeDebate} TradeDebate */
/** @typedef {import('@field-elevate/shared-types').TradeParameters} TradeParameters */
/** @typedef {import('@field-elevate/shared-types').SystemEvent} SystemEvent */
/** @typedef {import('@field-elevate/shared-types').TradeStatus} TradeStatus */

const fastify = Fastify({ logger: true });

// Redis client
let redis;

// Initialize Redis connection
async function initRedis() {
  redis = createClient({
    url: process.env.REDIS_URL
  });
  
  redis.on('error', (err) => console.log('Redis Client Error', err));
  
  await redis.connect();
  console.log('Connected to Redis');
}

// Health check
fastify.get('/health', async (request, reply) => {
  const health = {
    status: 'healthy',
    service: 'data-hub',
    version: '1.0.0',
    timestamp: new Date().toISOString(),
    redis: redis?.isReady ? 'connected' : 'disconnected'
  };
  
  return health;
});

// Root endpoint
fastify.get('/', async (request, reply) => {
  return {
    message: 'Field Elevate Data Hub',
    version: '1.0.0',
    endpoints: [
      '/health',
      '/api/market/:symbol',
      '/api/prices/:symbol',
      '/api/trades',
      '/api/trades/:id',
      '/api/events'
    ]
  };
});

// Get market data for a symbol
fastify.get('/api/market/:symbol', async (request, reply) => {
  const { symbol } = request.params;
  
  // For now, return mock data
  // Later we'll integrate real market data APIs
  const mockData = {
    symbol: symbol.toUpperCase(),
    price: Math.random() * 1000 + 100,
    change24h: (Math.random() - 0.5) * 10,
    volume24h: Math.random() * 1000000,
    timestamp: new Date().toISOString()
  };
  
  // Cache in Redis
  if (redis?.isReady) {
    await redis.setEx(
      `market:${symbol}`,
      60, // Cache for 60 seconds
      JSON.stringify(mockData)
    );
  }
  
  return mockData;
});

// Get cached price
fastify.get('/api/prices/:symbol', async (request, reply) => {
  const { symbol } = request.params;
  
  if (redis?.isReady) {
    const cached = await redis.get(`market:${symbol}`);
    if (cached) {
      return JSON.parse(cached);
    }
  }
  
  return { error: 'No data available for ' + symbol };
});

// NEW: Get all trades
fastify.get('/api/trades', async (request, reply) => {
  if (redis?.isReady) {
    const tradeKeys = await redis.keys('trade:*');
    const trades = [];

    for (const key of tradeKeys) {
      const tradeData = await redis.get(key);
      if (tradeData) {
        /** @type {Trade} */
        const trade = JSON.parse(tradeData);
        trades.push(trade);
      }
    }

    return trades;
  }

  return [];
});

// NEW: Get trade by ID
fastify.get('/api/trades/:id', async (request, reply) => {
  const { id } = request.params;

  if (redis?.isReady) {
    const tradeData = await redis.get(`trade:${id}`);
    if (tradeData) {
      /** @type {Trade} */
      const trade = JSON.parse(tradeData);
      return trade;
    }
  }

  reply.code(404);
  return { error: 'Trade not found' };
});

// NEW: Create a new trade
fastify.post('/api/trades', async (request, reply) => {
  /** @type {Trade} */
  const trade = {
    id: `trade-${Date.now()}`,
    status: 'pending',
    proposerId: request.body.proposerId || 'system',
    createdAt: new Date(),
    updatedAt: new Date(),
    parameters: request.body.parameters
  };

  // Validate trade parameters
  if (!trade.parameters?.asset || !trade.parameters?.side) {
    reply.code(400);
    return { error: 'Missing required trade parameters' };
  }

  // Store in Redis
  if (redis?.isReady) {
    await redis.setEx(
      `trade:${trade.id}`,
      3600, // Cache for 1 hour
      JSON.stringify(trade)
    );

    // Emit trade proposed event
    /** @type {SystemEvent} */
    const event = {
      id: `event-${Date.now()}`,
      type: 'trade.proposed',
      timestamp: new Date(),
      data: trade
    };

    await redis.publish('field-elevate-events', JSON.stringify(event));
  }

  return trade;
});

// NEW: Update trade status
fastify.patch('/api/trades/:id/status', async (request, reply) => {
  const { id } = request.params;
  /** @type {TradeStatus} */
  const { status } = request.body;

  if (redis?.isReady) {
    const tradeData = await redis.get(`trade:${id}`);
    if (tradeData) {
      /** @type {Trade} */
      const trade = JSON.parse(tradeData);
      trade.status = status;
      trade.updatedAt = new Date();

      await redis.setEx(
        `trade:${id}`,
        3600,
        JSON.stringify(trade)
      );

      return trade;
    }
  }

  reply.code(404);
  return { error: 'Trade not found' };
});

// NEW: Get system events
fastify.get('/api/events', async (request, reply) => {
  const { limit = 10 } = request.query;

  if (redis?.isReady) {
    const eventKeys = await redis.keys('event:*');
    const events = [];

    // Get latest events
    for (const key of eventKeys.slice(-limit)) {
      const eventData = await redis.get(key);
      if (eventData) {
        /** @type {SystemEvent} */
        const event = JSON.parse(eventData);
        events.push(event);
      }
    }

    return events.reverse(); // Latest first
  }

  return [];
});

// Start server
const start = async () => {
  try {
    // Initialize Redis
    if (process.env.REDIS_URL) {
      await initRedis();
    }
    
    const port = process.env.PORT || 3001;
    await fastify.listen({ port: parseInt(port), host: '0.0.0.0' });
    console.log(`Data Hub listening on port ${port}`);
  } catch (err) {
    fastify.log.error(err);
    process.exit(1);
  }
};

start();
