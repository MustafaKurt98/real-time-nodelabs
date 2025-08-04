const rabbitmqConfig = require('../config/rabbitmq');
const logger = require('../utils/logger');

class RabbitMQService {
    constructor() {
        this.isConsuming = false;
    }

    async publishMessage(queueName, message, options = {}) {
        try {
            if (!rabbitmqConfig.isReady()) {
                throw new Error('RabbitMQ not ready');
            }

            const channel = rabbitmqConfig.getChannel();
            const messageBuffer = Buffer.from(JSON.stringify(message));

            const publishOptions = {
                persistent: true,
                timestamp: Date.now(),
                ...options
            };

            const result = await channel.sendToQueue(queueName, messageBuffer, publishOptions);

            logger.info('🐰 RABBITMQ: Message published', {
                queue: queueName,
                messageId: message.id || 'unknown',
                success: result
            });

            return result;
        } catch (error) {
            logger.logError('RABBITMQ_PUBLISH', error, { queueName, message });
            throw error;
        }
    }

    async publishAutoMessage(autoMessageData) {
        try {
            const message = {
                id: autoMessageData._id,
                senderId: autoMessageData.sender,
                recipientId: autoMessageData.receiver,
                content: autoMessageData.content,
                autoMessageId: autoMessageData._id,
                type: 'auto_message',
                createdAt: new Date().toISOString()
            };

            await this.publishMessage('message_sending_queue', message);

            logger.info('🐰 RABBITMQ: Auto message queued', {
                autoMessageId: autoMessageData._id,
                senderId: autoMessageData.sender,
                recipientId: autoMessageData.receiver
            });

            return true;
        } catch (error) {
            logger.logError('RABBITMQ_PUBLISH_AUTO_MESSAGE', error, { autoMessageData });
            throw error;
        }
    }

    async startConsumer(queueName, processorFunction) {
        try {
            if (!rabbitmqConfig.isReady()) {
                throw new Error('RabbitMQ not ready');
            }

            if (this.isConsuming) {
                logger.warn('🐰 RABBITMQ: Consumer already running');
                return;
            }

            const channel = rabbitmqConfig.getChannel();

            await channel.prefetch(1);

            logger.info('🐰 RABBITMQ: Starting consumer', { queue: queueName });

            this.isConsuming = true;

            await channel.consume(queueName, async (msg) => {
                if (!msg) return;

                try {
                    const content = msg.content.toString();
                    const messageData = JSON.parse(content);

                    logger.info('🐰 RABBITMQ: Processing message', {
                        queue: queueName,
                        messageId: messageData.id || 'unknown',
                        type: messageData.type || 'unknown'
                    });

                    await processorFunction(messageData, msg);

                    channel.ack(msg);

                    logger.info('🐰 RABBITMQ: Message processed successfully', {
                        messageId: messageData.id || 'unknown'
                    });

                } catch (error) {
                    logger.logError('RABBITMQ_PROCESS_MESSAGE', error, {
                        queue: queueName,
                        messageContent: msg.content.toString()
                    });

                    channel.nack(msg, false, false);

                    await this.sendToDeadLetter(msg);
                }
            }, {
                noAck: false
            });

            logger.info('🐰 RABBITMQ: Consumer started successfully', { queue: queueName });

        } catch (error) {
            logger.logError('RABBITMQ_START_CONSUMER', error, { queueName });
            this.isConsuming = false;
            throw error;
        }
    }

    async sendToDeadLetter(originalMessage) {
        try {
            const channel = rabbitmqConfig.getChannel();
            const deadLetterData = {
                originalMessage: originalMessage.content.toString(),
                failedAt: new Date().toISOString(),
                reason: 'Processing failed'
            };

            await channel.sendToQueue(
                'message_failed_queue',
                Buffer.from(JSON.stringify(deadLetterData)),
                { persistent: true }
            );

            logger.info('🐰 RABBITMQ: Message sent to dead letter queue');
        } catch (error) {
            logger.logError('RABBITMQ_DEAD_LETTER', error);
        }
    }

    async stopConsumer() {
        try {
            this.isConsuming = false;
            logger.info('🐰 RABBITMQ: Consumer stopped');
        } catch (error) {
            logger.logError('RABBITMQ_STOP_CONSUMER', error);
        }
    }

    async getQueueInfo(queueName) {
        try {
            if (!rabbitmqConfig.isReady()) {
                throw new Error('RabbitMQ not ready');
            }

            const channel = rabbitmqConfig.getChannel();
            const queueInfo = await channel.checkQueue(queueName);

            logger.debug('🐰 RABBITMQ: Queue info', {
                queue: queueName,
                messageCount: queueInfo.messageCount,
                consumerCount: queueInfo.consumerCount
            });

            return {
                messageCount: queueInfo.messageCount || 0,
                consumerCount: queueInfo.consumerCount || 0
            };
        } catch (error) {
            logger.logError('RABBITMQ_QUEUE_INFO', error, { queueName });
            throw error;
        }
    }

    getConnectionStatus() {
        return {
            isConnected: rabbitmqConfig.isReady(),
            isConsuming: this.isConsuming
        };
    }
}

module.exports = new RabbitMQService();
