const cron = require('node-cron');
const autoMessageService = require('../services/autoMessageService');
const rabbitmqService = require('../services/rabbitmqService');
const logger = require('./logger');

class CronJobManager {
    constructor() {
        this.jobs = new Map();
        this.isInitialized = false;
    }

    async initializeCronJobs() {
        try {
            if (this.isInitialized) {
                logger.warn('🕐 CRON: Already initialized');
                return;
            }

            logger.info('🕐 CRON: Initializing cron jobs...');

            this.setupMessagePlanningJob();

            this.setupWorkerJob();

            await this.setupMessageConsumer();

            this.isInitialized = true;
            logger.info('🕐 CRON: All cron jobs initialized successfully');

        } catch (error) {
            logger.logError('CRON_INITIALIZATION', error);
            throw error;
        }
    }

    setupMessagePlanningJob() {
        const cronExpression = process.env.NODE_ENV === 'development'
            ? '*/5 * * * *'
            : '0 2 * * *';

        const planningJob = cron.schedule(cronExpression, async () => {
            try {
                logger.info('🕐 CRON: Message planning job triggered');

                const result = await autoMessageService.planAutoMessages();

                if (result.success) {
                    logger.info('🕐 CRON: Message planning completed successfully', {
                        messagesPlanned: result.messagesPlanned,
                        pairsProcessed: result.pairsProcessed
                    });
                } else {
                    logger.warn('🕐 CRON: Message planning failed', {
                        reason: result.reason,
                        error: result.error
                    });
                }

            } catch (error) {
                logger.logError('CRON_MESSAGE_PLANNING', error);
            }
        }, {
            scheduled: true,
            timezone: "Europe/Istanbul"
        });

        this.jobs.set('messagePlanning', planningJob);

        logger.info('🕐 CRON: Message planning job scheduled', {
            expression: cronExpression,
            timezone: 'Europe/Istanbul'
        });
    }

    setupWorkerJob() {
        const cronExpression = process.env.NODE_ENV === 'development'
            ? '*/30 * * * * *'
            : '*/1 * * * *';

        const workerJob = cron.schedule(cronExpression, async () => {
            try {
                const result = await autoMessageService.processQueuedMessages();

                if (result.success && result.processedCount > 0) {
                    logger.info('⏰ WORKER: Queue processing completed', {
                        processed: result.processedCount,
                        queued: result.queuedCount,
                        failed: result.failedCount
                    });
                }

            } catch (error) {
                logger.logError('CRON_WORKER', error);
            }
        }, {
            scheduled: true,
            timezone: "Europe/Istanbul"
        });

        this.jobs.set('worker', workerJob);

        logger.info('⏰ WORKER: Worker job scheduled', {
            expression: cronExpression,
            timezone: 'Europe/Istanbul'
        });
    }

    async setupMessageConsumer() {
        try {
            await rabbitmqService.startConsumer(
                'message_sending_queue',
                async (messageData, originalMessage) => {
                    await autoMessageService.processAutoMessageFromQueue(messageData);
                }
            );

            logger.info('📬 CONSUMER: Message consumer started successfully');

        } catch (error) {
            logger.logError('CONSUMER_SETUP', error);
            throw error;
        }
    }

    async triggerMessagePlanning() {
        try {
            logger.info('🕐 MANUAL: Triggering message planning manually');
            const result = await autoMessageService.planAutoMessages();
            logger.info('🕐 MANUAL: Manual message planning result', result);
            return result;
        } catch (error) {
            logger.logError('MANUAL_MESSAGE_PLANNING', error);
            throw error;
        }
    }

    async triggerWorkerJob() {
        try {
            logger.info('⏰ MANUAL: Triggering worker job manually');
            const result = await autoMessageService.processQueuedMessages();
            logger.info('⏰ MANUAL: Manual worker job result', result);
            return result;
        } catch (error) {
            logger.logError('MANUAL_WORKER', error);
            throw error;
        }
    }

    getJobStatus() {
        const status = {};

        for (const [name, job] of this.jobs.entries()) {
            status[name] = {
                running: job.running || false,
                scheduled: job.scheduled || false
            };
        }

        return {
            initialized: this.isInitialized,
            rabbitMQ: {
                isConnected: rabbitmqService.getConnectionStatus().isConnected,
                isConsuming: rabbitmqService.getConnectionStatus().isConsuming
            },
            jobs: status
        };
    }

    stopAllJobs() {
        try {
            for (const [name, job] of this.jobs.entries()) {
                job.stop();
                logger.info(`🕐 CRON: Job stopped - ${name}`);
            }

            rabbitmqService.stopConsumer();
            this.isInitialized = false;

            logger.info('🕐 CRON: All jobs stopped');
        } catch (error) {
            logger.logError('CRON_STOP_ALL', error);
        }
    }

    stopJob(jobName) {
        try {
            const job = this.jobs.get(jobName);
            if (job) {
                job.stop();
                logger.info(`🕐 CRON: Job stopped - ${jobName}`);
            } else {
                logger.warn(`🕐 CRON: Job not found - ${jobName}`);
            }
        } catch (error) {
            logger.logError('CRON_STOP_JOB', error, { jobName });
        }
    }

    startJob(jobName) {
        try {
            const job = this.jobs.get(jobName);
            if (job) {
                job.start();
                logger.info(`🕐 CRON: Job started - ${jobName}`);
            } else {
                logger.warn(`🕐 CRON: Job not found - ${jobName}`);
            }
        } catch (error) {
            logger.logError('CRON_START_JOB', error, { jobName });
        }
    }

    async getAutoMessageStats() {
        try {
            return {
                autoMessages: { total: 0, pending: 0, queued: 0, sent: 0 },
                queue: {
                    messageCount: 0,
                    consumerCount: 0
                },
                systemStatus: {
                    initialized: this.isInitialized,
                    rabbitMQ: {
                        isConnected: true,
                        isConsuming: true
                    },
                    jobs: {}
                }
            };
        } catch (error) {
            logger.logError('CRON_STATS', error);
            return { error: error.message };
        }
    }
}

module.exports = new CronJobManager();
