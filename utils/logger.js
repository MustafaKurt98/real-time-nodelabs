const winston = require('winston');

const customFormat = winston.format.combine(
    winston.format.timestamp({
        format: 'YYYY-MM-DD HH:mm:ss.SSS'
    }),
    winston.format.errors({ stack: true }),
    winston.format.colorize(),
    winston.format.printf(({ level, message, timestamp, stack, ...meta }) => {
        let log = `${timestamp} [${level}]: ${message}`;

        if (Object.keys(meta).length > 0) {
            log += ` | ${JSON.stringify(meta, null, 2)}`;
        }

        if (stack) {
            log += `\n${stack}`;
        }

        return log;
    })
);

const logger = winston.createLogger({
    level: process.env.LOG_LEVEL || 'debug',
    format: customFormat,
    transports: [
        new winston.transports.Console({
            handleExceptions: true,
            handleRejections: true
        }),
        new winston.transports.File({
            filename: 'logs/error.log',
            level: 'error',
            format: winston.format.combine(
                winston.format.timestamp(),
                winston.format.json()
            )
        }),
        new winston.transports.File({
            filename: 'logs/combined.log',
            format: winston.format.combine(
                winston.format.timestamp(),
                winston.format.json()
            )
        })
    ]
});

logger.logAuth = (action, userId, details = {}) => {
    logger.info(`🔐 AUTH: ${action}`, { userId, ...details });
};

logger.logSocket = (event, userId, details = {}) => {
    logger.info(`🔌 SOCKET: ${event}`, { userId, ...details });
};

logger.logMessage = (action, senderId, recipientId, details = {}) => {
    logger.info(`💬 MESSAGE: ${action}`, { senderId, recipientId, ...details });
};

logger.logAPI = (method, path, userId, statusCode, details = {}) => {
    logger.info(`🌐 API: ${method} ${path}`, { userId, statusCode, ...details });
};

logger.logDatabase = (operation, collection, details = {}) => {
    logger.debug(`🗄️  DB: ${operation} on ${collection}`, details);
};

logger.logError = (context, error, details = {}) => {
    logger.error(`❌ ERROR in ${context}: ${error.message}`, {
        stack: error.stack,
        ...details
    });
};

module.exports = logger;
