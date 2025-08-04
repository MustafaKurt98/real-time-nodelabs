const AutoMessage = require('../models/AutoMessage');
const User = require('../models/User');
const messageService = require('./messageService');
const rabbitmqService = require('./rabbitmqService');
const logger = require('../utils/logger');

class AutoMessageService {
    constructor() {
        this.autoMessageTemplates = [
            "Merhaba! Nasıl gidiyor?",
            "Bugün nasıl geçiyor?",
            "Yeni projeler nasıl?",
            "Kahve içmeye ne dersin?",
            "Hafta sonu planların nasıl?",
            "İyi akşamlar! Keyifli bir gün geçirdin mi?",
            "Selam! Uzun zamandır konuşmamıştık.",
            "Bu hava nasıl da güzel değil mi?",
            "Yeni bir kitap okudun mu son zamanlarda?",
            "Film önerisi var mı?",
            "Spor yapıyor musun bu aralar?",
            "Tatil planların var mı?",
            "Yemek tarifin var mı güzel bir?",
            "Müzik önerebilir misin?",
            "Bugün productive bir gün müydü?"
        ];
    }

    async planAutoMessages() {
        try {
            logger.info('🕐 CRON: Starting auto message planning');

            const activeUsers = await User.find({}).select('_id username email');

            if (activeUsers.length < 2) {
                logger.warn('🕐 CRON: Not enough users for auto messaging', {
                    userCount: activeUsers.length
                });
                return { success: false, reason: 'insufficient_users' };
            }

            const shuffledUsers = this.shuffleArray([...activeUsers]);
            logger.info('🕐 CRON: Users shuffled', { userCount: shuffledUsers.length });

            const autoMessages = [];
            const pairs = [];

            for (let i = 0; i < shuffledUsers.length - 1; i += 2) {
                const sender = shuffledUsers[i];
                const receiver = shuffledUsers[i + 1];

                if (sender && receiver) {
                    pairs.push({ sender, receiver });
                }
            }

            if (shuffledUsers.length % 2 !== 0 && shuffledUsers.length > 2) {
                const lastUser = shuffledUsers[shuffledUsers.length - 1];
                const firstUser = shuffledUsers[0];
                pairs.push({ sender: lastUser, receiver: firstUser });
            }

            logger.info('🕐 CRON: User pairs created', { pairCount: pairs.length });

            for (const pair of pairs) {
                const sendDate = this.generateRandomSendDate();
                const content = this.getRandomMessageTemplate();

                const autoMessage = new AutoMessage({
                    sender: pair.sender._id,
                    receiver: pair.receiver._id,
                    content: content,
                    sendDate: sendDate,
                    isQueued: false,
                    isSent: false
                });

                const savedMessage = await autoMessage.save();
                autoMessages.push(savedMessage);

                logger.debug('🕐 CRON: Auto message planned', {
                    id: savedMessage._id,
                    sender: pair.sender.username,
                    receiver: pair.receiver.username,
                    sendDate: sendDate.toISOString(),
                    content: content.substring(0, 30) + '...'
                });
            }

            logger.info('🕐 CRON: Auto message planning completed', {
                messagesPlanned: autoMessages.length,
                pairsProcessed: pairs.length
            });

            return {
                success: true,
                messagesPlanned: autoMessages.length,
                pairsProcessed: pairs.length,
                nextCheck: new Date(Date.now() + 24 * 60 * 60 * 1000)
            };

        } catch (error) {
            logger.logError('AUTO_MESSAGE_PLANNING', error);
            return { success: false, error: error.message };
        }
    }

    async processQueuedMessages() {
        try {
            logger.debug('⏰ WORKER: Checking for messages to queue');

            const pendingMessages = await AutoMessage.find({
                sendDate: { $lte: new Date() },
                isQueued: false,
                isSent: false
            }).populate('sender receiver', 'username email');

            if (pendingMessages.length === 0) {
                logger.debug('⏰ WORKER: No pending messages found');
                return { success: true, processedCount: 0 };
            }

            logger.info('⏰ WORKER: Found pending messages', {
                count: pendingMessages.length
            });

            let queuedCount = 0;
            let failedCount = 0;

            for (const autoMessage of pendingMessages) {
                try {
                    await rabbitmqService.publishAutoMessage(autoMessage);

                    autoMessage.isQueued = true;
                    await autoMessage.save();

                    queuedCount++;

                    logger.debug('⏰ WORKER: Message queued', {
                        autoMessageId: autoMessage._id,
                        sender: autoMessage.sender.username,
                        receiver: autoMessage.receiver.username
                    });

                } catch (error) {
                    failedCount++;
                    logger.logError('AUTO_MESSAGE_QUEUE_SINGLE', error, {
                        autoMessageId: autoMessage._id
                    });
                }
            }

            logger.info('⏰ WORKER: Queue processing completed', {
                total: pendingMessages.length,
                queued: queuedCount,
                failed: failedCount
            });

            return {
                success: true,
                processedCount: pendingMessages.length,
                queuedCount,
                failedCount
            };

        } catch (error) {
            logger.logError('AUTO_MESSAGE_QUEUE_WORKER', error);
            return { success: false, error: error.message };
        }
    }

    async processAutoMessageFromQueue(messageData) {
        try {
            logger.info('📬 CONSUMER: Processing auto message', {
                autoMessageId: messageData.autoMessageId,
                senderId: messageData.senderId,
                recipientId: messageData.recipientId
            });

            const realMessage = await messageService.sendMessage(
                messageData.senderId,
                messageData.recipientId,
                messageData.content
            );

            await AutoMessage.findByIdAndUpdate(messageData.autoMessageId, {
                isSent: true
            });

            logger.info('📬 CONSUMER: Auto message sent successfully', {
                autoMessageId: messageData.autoMessageId,
                realMessageId: realMessage._id,
                conversationId: realMessage.conversationId
            });


            return {
                success: true,
                realMessage,
                autoMessageId: messageData.autoMessageId
            };

        } catch (error) {
            logger.logError('AUTO_MESSAGE_CONSUMER', error, { messageData });
            throw error;
        }
    }


    shuffleArray(array) {
        const shuffled = [...array];
        for (let i = shuffled.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
        }
        return shuffled;
    }

    generateRandomSendDate() {
        const now = new Date();
        const minDelay = 1 * 60 * 60 * 1000;
        const maxDelay = 24 * 60 * 60 * 1000;
        const randomDelay = Math.floor(Math.random() * (maxDelay - minDelay)) + minDelay;

        return new Date(now.getTime() + randomDelay);
    }

    getRandomMessageTemplate() {
        const randomIndex = Math.floor(Math.random() * this.autoMessageTemplates.length);
        return this.autoMessageTemplates[randomIndex];
    }

    async getAutoMessageStats() {
        try {
            const stats = await AutoMessage.aggregate([
                {
                    $group: {
                        _id: null,
                        total: { $sum: 1 },
                        pending: { $sum: { $cond: [{ $and: [{ $eq: ["$isQueued", false] }, { $eq: ["$isSent", false] }] }, 1, 0] } },
                        queued: { $sum: { $cond: [{ $and: [{ $eq: ["$isQueued", true] }, { $eq: ["$isSent", false] }] }, 1, 0] } },
                        sent: { $sum: { $cond: ["$isSent", 1, 0] } }
                    }
                }
            ]);

            return stats[0] || { total: 0, pending: 0, queued: 0, sent: 0 };
        } catch (error) {
            logger.logError('AUTO_MESSAGE_STATS', error);
            return { total: 0, pending: 0, queued: 0, sent: 0 };
        }
    }
}

module.exports = new AutoMessageService();
