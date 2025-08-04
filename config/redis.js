const redis = require('redis');
const logger = require('../utils/logger');

class RedisConfig {
    constructor() {
        this.client = null;
        this.isConnected = false;
        this.reconnectAttempts = 0;
        this.maxReconnectAttempts = 5;
        this.reconnectDelay = 2000;
    }

    async connect() {
        try {
            this.client = redis.createClient({
                url: process.env.REDIS_URL || 'redis://localhost:6379',
                retry_strategy: (options) => {
                    if (options.error && options.error.code === 'ECONNREFUSED') {
                        logger.logError('REDIS_CONNECTION_REFUSED', options.error);
                        return new Error('Redis connection refused');
                    }

                    if (options.total_retry_time > 1000 * 60 * 60) {
                        logger.logError('REDIS_RETRY_TIMEOUT', new Error('Redis retry time exhausted'));
                        return new Error('Retry time exhausted');
                    }

                    if (options.attempt > this.maxReconnectAttempts) {
                        logger.logError('REDIS_MAX_RETRIES', new Error('Max retry attempts reached'));
                        return new Error('Max retry attempts reached');
                    }

                    return Math.min(options.attempt * 100, 3000);
                }
            });

            this.client.on('connect', () => {
                logger.info('📟 REDIS: Connecting to Redis server');
            });

            this.client.on('ready', () => {
                this.isConnected = true;
                this.reconnectAttempts = 0;
                logger.info('📟 REDIS: Connected and ready');
            });

            this.client.on('error', (error) => {
                this.isConnected = false;
                logger.logError('REDIS_ERROR', error);
                this.handleReconnect();
            });

            this.client.on('end', () => {
                this.isConnected = false;
                logger.info('📟 REDIS: Connection ended');
            });

            this.client.on('reconnecting', () => {
                logger.info('📟 REDIS: Reconnecting...', {
                    attempt: this.reconnectAttempts + 1,
                    maxAttempts: this.maxReconnectAttempts
                });
            });

            await this.client.connect();

            logger.info('📟 REDIS: Initial connection successful');

        } catch (error) {
            this.isConnected = false;
            logger.logError('REDIS_CONNECT', error);
            throw error;
        }
    }

    async handleReconnect() {
        if (this.reconnectAttempts >= this.maxReconnectAttempts) {
            logger.error('📟 REDIS: Max reconnection attempts reached');
            return;
        }

        this.reconnectAttempts++;
        logger.info('📟 REDIS: Attempting to reconnect...', {
            attempt: this.reconnectAttempts,
            maxAttempts: this.maxReconnectAttempts
        });

        setTimeout(async () => {
            try {
                if (!this.isConnected) {
                    await this.connect();
                }
            } catch (error) {
                logger.logError('REDIS_RECONNECT', error);
            }
        }, this.reconnectDelay);
    }

    async disconnect() {
        try {
            if (this.client) {
                await this.client.quit();
                this.isConnected = false;
                logger.info('📟 REDIS: Disconnected');
            }
        } catch (error) {
            logger.logError('REDIS_DISCONNECT', error);
        }
    }

    getClient() {
        if (!this.isConnected || !this.client) {
            throw new Error('Redis not connected');
        }
        return this.client;
    }

    isReady() {
        return this.isConnected && this.client;
    }

    async ping() {
        try {
            if (!this.isReady()) {
                throw new Error('Redis not ready');
            }
            const result = await this.client.ping();
            return result === 'PONG';
        } catch (error) {
            logger.logError('REDIS_PING', error);
            return false;
        }
    }
}

module.exports = new RedisConfig();
