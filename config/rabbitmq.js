const amqp = require('amqplib');
const logger = require('../utils/logger');

class RabbitMQConfig {
    constructor() {
        this.connection = null;
        this.channel = null;
        this.isConnected = false;
        this.reconnectAttempts = 0;
        this.maxReconnectAttempts = 5;
        this.reconnectDelay = 5000;
    }

    async connect() {
        try {
            const rabbitUrl = process.env.RABBITMQ_URL || 'amqp://localhost';

            logger.info('🐰 RABBITMQ: Connecting...', { url: rabbitUrl });

            this.connection = await amqp.connect(rabbitUrl);
            this.channel = await this.connection.createChannel();

            this.connection.on('error', (err) => {
                logger.logError('RABBITMQ_CONNECTION', err);
                this.isConnected = false;
                this.reconnect();
            });

            this.connection.on('close', () => {
                logger.info('🐰 RABBITMQ: Connection closed');
                this.isConnected = false;
                this.reconnect();
            });

            this.isConnected = true;
            this.reconnectAttempts = 0;

            logger.info('🐰 RABBITMQ: Connected successfully');

            await this.setupQueues();

            return this.channel;
        } catch (error) {
            logger.logError('RABBITMQ_CONNECT', error);
            this.isConnected = false;
            await this.reconnect();
            throw error;
        }
    }

    async setupQueues() {
        try {
            await this.channel.assertQueue('message_sending_queue', {
                durable: true,
                arguments: {
                    'x-max-retries': 3
                }
            });

            await this.channel.assertQueue('message_failed_queue', {
                durable: true
            });

            logger.info('🐰 RABBITMQ: Queues setup completed', {
                queues: ['message_sending_queue', 'message_failed_queue']
            });
        } catch (error) {
            logger.logError('RABBITMQ_SETUP_QUEUES', error);
            throw error;
        }
    }

    async reconnect() {
        if (this.reconnectAttempts >= this.maxReconnectAttempts) {
            logger.error('🐰 RABBITMQ: Max reconnect attempts reached');
            return;
        }

        this.reconnectAttempts++;
        logger.info('🐰 RABBITMQ: Reconnecting...', {
            attempt: this.reconnectAttempts,
            maxAttempts: this.maxReconnectAttempts
        });

        setTimeout(async () => {
            try {
                await this.connect();
            } catch (error) {
                logger.logError('RABBITMQ_RECONNECT', error);
            }
        }, this.reconnectDelay);
    }

    async disconnect() {
        try {
            if (this.channel) {
                await this.channel.close();
            }
            if (this.connection) {
                await this.connection.close();
            }
            this.isConnected = false;
            logger.info('🐰 RABBITMQ: Disconnected');
        } catch (error) {
            logger.logError('RABBITMQ_DISCONNECT', error);
        }
    }

    getChannel() {
        if (!this.isConnected || !this.channel) {
            throw new Error('RabbitMQ not connected');
        }
        return this.channel;
    }

    isReady() {
        return this.isConnected && !!this.channel;
    }
}

module.exports = new RabbitMQConfig();
