require('dotenv').config();

const http = require('http');
const app = require('./app');
const connectDB = require('./config/db');
const logger = require('./utils/logger');
const rabbitmqConfig = require('./config/rabbitmq');
const redisConfig = require('./config/redis');
const elasticsearchConfig = require('./config/elasticsearch');
const searchService = require('./services/searchService');
const cronJobManager = require('./utils/cronJobs');

const PORT = process.env.PORT || 3000;

async function initializeServices() {
    try {
        await connectDB();

        await redisConfig.connect();

        await rabbitmqConfig.connect();

        const elasticConnected = await elasticsearchConfig.connect();
        if (elasticConnected) {
            await searchService.initialize();
        }

        await cronJobManager.initializeCronJobs();

        logger.info('🎯 SYSTEM: All services initialized successfully');

    } catch (error) {
        logger.logError('SYSTEM_INITIALIZATION', error);
        process.exit(1);
    }
}

initializeServices();

const server = http.createServer(app);

const io = require('socket.io')(server, {
    cors: {
        origin: "*",
        methods: ["GET", "POST"]
    }
});

global.io = io;

require('./socket')(io);

server.listen(PORT, '0.0.0.0', () => {
    logger.info(`🚀 SERVER STARTED`, {
        port: PORT,
        environment: process.env.NODE_ENV,
        localhost: `http://localhost:${PORT}`,
        networkAccess: `http://0.0.0.0:${PORT}`
    });
    logger.info(`📊 SYSTEM READY`, {
        logLevel: logger.level,
        socketIOEnabled: true,
        authEnabled: true,
        rabbitMQEnabled: true,
        cronJobsEnabled: true,
        autoMessagingEnabled: true
    });
});

const gracefulShutdown = async () => {
    logger.info('🛑 SHUTDOWN: Starting graceful shutdown...');

    try {
        cronJobManager.stopAllJobs();

        await redisConfig.disconnect();

        await rabbitmqConfig.disconnect();

        await elasticsearchConfig.disconnect();

        server.close(() => {
            logger.info('🛑 SHUTDOWN: Server closed');
            process.exit(0);
        });

        setTimeout(() => {
            logger.error('🛑 SHUTDOWN: Force shutdown');
            process.exit(1);
        }, 10000);

    } catch (error) {
        logger.logError('SHUTDOWN_ERROR', error);
        process.exit(1);
    }
};

process.on('unhandledRejection', (err, promise) => {
    logger.logError('UNHANDLED_REJECTION', err);
    gracefulShutdown();
});

process.on('uncaughtException', (err) => {
    logger.logError('UNCAUGHT_EXCEPTION', err);
    gracefulShutdown();
});

process.on('SIGTERM', gracefulShutdown);
process.on('SIGINT', gracefulShutdown);