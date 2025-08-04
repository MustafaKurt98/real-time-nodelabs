const logger = require('./logger');
const fs = require('fs').promises;
const path = require('path');

class ErrorTracker {
    constructor() {
        this.errorStats = new Map();
        this.recentErrors = [];
        this.maxRecentErrors = 100;
        this.errorLogPath = path.join(__dirname, '../logs/errors.json');
        this.initializeErrorTracking();
    }

    async initializeErrorTracking() {
        try {
            await this.loadErrorHistory();
            logger.info('🚨 ERROR_TRACKER: Error tracking sistemi başlatıldı');
        } catch (error) {
            logger.error('🚨 ERROR_TRACKER: Başlatma hatası:', error);
        }
    }

    async loadErrorHistory() {
        try {
            const data = await fs.readFile(this.errorLogPath, 'utf8');
            const history = JSON.parse(data);
            this.recentErrors = history.recentErrors || [];
            this.errorStats = new Map(history.errorStats || []);
        } catch (error) {
            logger.info('🚨 ERROR_TRACKER: Yeni error tracking dosyası oluşturuluyor');
        }
    }

    async saveErrorHistory() {
        try {
            const data = {
                recentErrors: this.recentErrors,
                errorStats: Array.from(this.errorStats.entries()),
                lastSaved: new Date().toISOString()
            };
            await fs.writeFile(this.errorLogPath, JSON.stringify(data, null, 2));
        } catch (error) {
            logger.error('🚨 ERROR_TRACKER: Kaydetme hatası:', error);
        }
    }

    captureError(error, context = {}) {
        const errorData = this.processError(error, context);

        this.updateErrorStats(errorData);

        this.addToRecentErrors(errorData);

        this.logError(errorData);

        this.checkCriticalError(errorData);

        this.saveErrorHistory();

        return errorData.id;
    }

    processError(error, context) {
        const errorId = this.generateErrorId();
        const timestamp = new Date();

        const errorData = {
            id: errorId,
            timestamp: timestamp.toISOString(),
            message: error.message || 'Bilinmeyen hata',
            stack: error.stack || '',
            name: error.name || 'Error',
            statusCode: error.statusCode || 500,
            isOperational: error.isOperational || false,

            userId: context.userId || 'anonymous',
            route: context.route || 'unknown',
            method: context.method || 'unknown',
            userAgent: context.userAgent || 'unknown',
            ip: context.ip || 'unknown',

            nodeVersion: process.version,
            platform: process.platform,
            memory: process.memoryUsage(),

            environment: process.env.NODE_ENV || 'development',
            requestBody: context.requestBody ? JSON.stringify(context.requestBody).substring(0, 500) : '',

            category: this.categorizeError(error),
            severity: this.calculateSeverity(error, context)
        };

        return errorData;
    }

    categorizeError(error) {
        const message = error.message?.toLowerCase() || '';
        const name = error.name?.toLowerCase() || '';

        if (name.includes('validation') || message.includes('validation')) {
            return 'VALIDATION';
        }
        if (name.includes('cast') || message.includes('cast')) {
            return 'DATABASE';
        }
        if (name.includes('jwt') || name.includes('token')) {
            return 'AUTHENTICATION';
        }
        if (error.statusCode >= 400 && error.statusCode < 500) {
            return 'CLIENT_ERROR';
        }
        if (error.statusCode >= 500) {
            return 'SERVER_ERROR';
        }
        if (message.includes('network') || message.includes('connection')) {
            return 'NETWORK';
        }
        if (message.includes('redis') || message.includes('rabbitmq') || message.includes('elasticsearch')) {
            return 'EXTERNAL_SERVICE';
        }

        return 'UNKNOWN';
    }

    calculateSeverity(error, context) {
        let severity = 'low';

        if (error.statusCode >= 500) {
            severity = 'high';
        } else if (error.statusCode >= 400) {
            severity = 'medium';
        }

        if (context.route?.includes('/auth/') || context.route?.includes('/messages/')) {
            if (severity === 'medium') severity = 'high';
            if (severity === 'low') severity = 'medium';
        }

        if (error.message?.includes('ECONNREFUSED') || error.message?.includes('timeout')) {
            severity = 'high';
        }

        return severity;
    }

    updateErrorStats(errorData) {
        const key = `${errorData.category}-${errorData.name}`;
        const currentStats = this.errorStats.get(key) || {
            count: 0,
            firstOccurrence: errorData.timestamp,
            lastOccurrence: errorData.timestamp,
            category: errorData.category,
            name: errorData.name,
            message: errorData.message
        };

        currentStats.count++;
        currentStats.lastOccurrence = errorData.timestamp;

        this.errorStats.set(key, currentStats);
    }

    addToRecentErrors(errorData) {
        this.recentErrors.unshift(errorData);

        if (this.recentErrors.length > this.maxRecentErrors) {
            this.recentErrors = this.recentErrors.slice(0, this.maxRecentErrors);
        }
    }

    logError(errorData) {
        const logMessage = `🚨 ERROR_CAPTURED [${errorData.id}] ${errorData.category}/${errorData.severity}: ${errorData.message}`;

        if (errorData.severity === 'high') {
            logger.error(logMessage, {
                errorId: errorData.id,
                category: errorData.category,
                userId: errorData.userId,
                route: errorData.route,
                stack: errorData.stack
            });
        } else if (errorData.severity === 'medium') {
            logger.warn(logMessage, {
                errorId: errorData.id,
                category: errorData.category,
                userId: errorData.userId,
                route: errorData.route
            });
        } else {
            logger.info(logMessage, {
                errorId: errorData.id,
                category: errorData.category
            });
        }
    }

    checkCriticalError(errorData) {
        if (errorData.severity === 'high') {
            const alarmMessage = `🚨 KRITIK HATA ALARMI!
                ID: ${errorData.id}
                Kategori: ${errorData.category}
                Mesaj: ${errorData.message}
                Kullanıcı: ${errorData.userId}
                Route: ${errorData.route}
                Zaman: ${errorData.timestamp}`;

            logger.error('🚨 CRITICAL_ERROR_ALARM', {
                errorId: errorData.id,
                alarmMessage
            });

            this.sendCriticalErrorNotification(errorData);
        }
    }

    sendCriticalErrorNotification(errorData) {
        logger.info(`📧 NOTIFICATION: Kritik hata bildirimi gönderildi - ${errorData.id}`);
    }

    generateErrorId() {
        const timestamp = Date.now();
        const random = Math.random().toString(36).substring(2, 8);
        return `ERR_${timestamp}_${random}`;
    }

    getErrorStats() {
        const stats = {
            totalErrors: this.recentErrors.length,
            errorsByCategory: {},
            errorsBySeverity: { high: 0, medium: 0, low: 0 },
            recentErrorsCount: this.recentErrors.length,
            topErrors: Array.from(this.errorStats.entries())
                .sort((a, b) => b[1].count - a[1].count)
                .slice(0, 10)
                .map(([key, stats]) => ({ ...stats, key }))
        };

        this.recentErrors.forEach(error => {
            stats.errorsByCategory[error.category] = (stats.errorsByCategory[error.category] || 0) + 1;
            stats.errorsBySeverity[error.severity]++;
        });

        return stats;
    }

    getRecentErrors(limit = 20) {
        return this.recentErrors.slice(0, limit);
    }

    searchErrors(query, filters = {}) {
        let errors = this.recentErrors;

        if (filters.category) {
            errors = errors.filter(error => error.category === filters.category);
        }

        if (filters.severity) {
            errors = errors.filter(error => error.severity === filters.severity);
        }

        if (filters.startDate) {
            const startDate = new Date(filters.startDate);
            errors = errors.filter(error => new Date(error.timestamp) >= startDate);
        }

        if (filters.endDate) {
            const endDate = new Date(filters.endDate);
            errors = errors.filter(error => new Date(error.timestamp) <= endDate);
        }

        if (query) {
            const searchTerm = query.toLowerCase();
            errors = errors.filter(error =>
                error.message.toLowerCase().includes(searchTerm) ||
                error.route.toLowerCase().includes(searchTerm) ||
                error.category.toLowerCase().includes(searchTerm)
            );
        }

        return errors;
    }

    clearErrorHistory() {
        this.recentErrors = [];
        this.errorStats.clear();
        this.saveErrorHistory();
        logger.info('🚨 ERROR_TRACKER: Error geçmişi temizlendi');
    }

    getHealthStatus() {
        const now = new Date();
        const lastHour = new Date(now.getTime() - 60 * 60 * 1000);

        const recentErrors = this.recentErrors.filter(error =>
            new Date(error.timestamp) > lastHour
        );

        const highSeverityErrors = recentErrors.filter(error => error.severity === 'high').length;
        const mediumSeverityErrors = recentErrors.filter(error => error.severity === 'medium').length;

        let healthStatus = 'healthy';
        if (highSeverityErrors > 5) {
            healthStatus = 'critical';
        } else if (highSeverityErrors > 2 || mediumSeverityErrors > 10) {
            healthStatus = 'warning';
        }

        return {
            status: healthStatus,
            errorsLastHour: recentErrors.length,
            highSeverityErrors,
            mediumSeverityErrors,
            healthCheckTime: now.toISOString()
        };
    }
}

const errorTracker = new ErrorTracker();

process.on('uncaughtException', (error) => {
    errorTracker.captureError(error, {
        category: 'UNCAUGHT_EXCEPTION',
        severity: 'high',
        route: 'system'
    });

    logger.error('🚨 UNCAUGHT_EXCEPTION:', error);
    process.exit(1);
});

process.on('unhandledRejection', (reason, promise) => {
    const error = reason instanceof Error ? reason : new Error(String(reason));
    errorTracker.captureError(error, {
        category: 'UNHANDLED_REJECTION',
        severity: 'high',
        route: 'system'
    });

    logger.error('🚨 UNHANDLED_REJECTION:', error);
});

module.exports = errorTracker;