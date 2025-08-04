const redisConfig = require('../config/redis');
const logger = require('../utils/logger');

class RedisService {
    constructor() {
        this.onlineUsersKey = 'online_users';
        this.sessionPrefix = 'session:';
        this.conversationCachePrefix = 'conversation:';
        this.tempDataPrefix = 'temp:';
    }

    async setUserOnline(userId, socketId = null) {
        try {
            const client = redisConfig.getClient();

            await client.sAdd(this.onlineUsersKey, userId);

            if (socketId) {
                await client.set(`socket:${socketId}`, userId, { EX: 3600 });
                await client.set(`user_socket:${userId}`, socketId, { EX: 3600 });
            }

            logger.info('📟 REDIS: User set online', { userId, socketId });
            return true;
        } catch (error) {
            logger.logError('REDIS_SET_ONLINE', error, { userId, socketId });
            throw error;
        }
    }

    async setUserOffline(userId, socketId = null) {
        try {
            const client = redisConfig.getClient();

            await client.sRem(this.onlineUsersKey, userId);

            if (socketId) {
                await client.del(`socket:${socketId}`);
            }
            await client.del(`user_socket:${userId}`);

            logger.info('📟 REDIS: User set offline', { userId, socketId });
            return true;
        } catch (error) {
            logger.logError('REDIS_SET_OFFLINE', error, { userId, socketId });
            throw error;
        }
    }

    async isUserOnline(userId) {
        try {
            const client = redisConfig.getClient();
            const isOnline = await client.sIsMember(this.onlineUsersKey, userId);

            logger.debug('📟 REDIS: User online check', { userId, isOnline });
            return isOnline;
        } catch (error) {
            logger.logError('REDIS_CHECK_ONLINE', error, { userId });
            return false;
        }
    }

    async getOnlineUsers() {
        try {
            const client = redisConfig.getClient();
            const onlineUsers = await client.sMembers(this.onlineUsersKey);

            logger.debug('📟 REDIS: Online users retrieved', { count: onlineUsers.length });
            return onlineUsers;
        } catch (error) {
            logger.logError('REDIS_GET_ONLINE_USERS', error);
            return [];
        }
    }

    async getOnlineUserCount() {
        try {
            const client = redisConfig.getClient();
            const count = await client.sCard(this.onlineUsersKey);

            logger.debug('📟 REDIS: Online user count', { count });
            return count;
        } catch (error) {
            logger.logError('REDIS_GET_ONLINE_COUNT', error);
            return 0;
        }
    }

    async getUserSocketId(userId) {
        try {
            const client = redisConfig.getClient();
            const socketId = await client.get(`user_socket:${userId}`);

            logger.debug('📟 REDIS: User socket ID retrieved', { userId, socketId });
            return socketId;
        } catch (error) {
            logger.logError('REDIS_GET_USER_SOCKET', error, { userId });
            return null;
        }
    }

    async setSession(sessionId, sessionData, expireSeconds = 3600) {
        try {
            const client = redisConfig.getClient();
            const key = `${this.sessionPrefix}${sessionId}`;

            await client.set(key, JSON.stringify(sessionData), { EX: expireSeconds });

            logger.debug('📟 REDIS: Session stored', { sessionId, expireSeconds });
            return true;
        } catch (error) {
            logger.logError('REDIS_SET_SESSION', error, { sessionId });
            throw error;
        }
    }

    async getSession(sessionId) {
        try {
            const client = redisConfig.getClient();
            const key = `${this.sessionPrefix}${sessionId}`;
            const sessionData = await client.get(key);

            if (sessionData) {
                const parsed = JSON.parse(sessionData);
                logger.debug('📟 REDIS: Session retrieved', { sessionId });
                return parsed;
            }

            logger.debug('📟 REDIS: Session not found', { sessionId });
            return null;
        } catch (error) {
            logger.logError('REDIS_GET_SESSION', error, { sessionId });
            return null;
        }
    }

    async deleteSession(sessionId) {
        try {
            const client = redisConfig.getClient();
            const key = `${this.sessionPrefix}${sessionId}`;
            const result = await client.del(key);

            logger.debug('📟 REDIS: Session deleted', { sessionId, deleted: result > 0 });
            return result > 0;
        } catch (error) {
            logger.logError('REDIS_DELETE_SESSION', error, { sessionId });
            return false;
        }
    }

    async cacheConversation(conversationId, conversationData, expireSeconds = 1800) {
        try {
            const client = redisConfig.getClient();
            const key = `${this.conversationCachePrefix}${conversationId}`;

            await client.set(key, JSON.stringify(conversationData), { EX: expireSeconds });

            logger.debug('📟 REDIS: Conversation cached', { conversationId, expireSeconds });
            return true;
        } catch (error) {
            logger.logError('REDIS_CACHE_CONVERSATION', error, { conversationId });
            throw error;
        }
    }

    async getCachedConversation(conversationId) {
        try {
            const client = redisConfig.getClient();
            const key = `${this.conversationCachePrefix}${conversationId}`;
            const conversationData = await client.get(key);

            if (conversationData) {
                const parsed = JSON.parse(conversationData);
                logger.debug('📟 REDIS: Cached conversation retrieved', { conversationId });
                return parsed;
            }

            logger.debug('📟 REDIS: Cached conversation not found', { conversationId });
            return null;
        } catch (error) {
            logger.logError('REDIS_GET_CACHED_CONVERSATION', error, { conversationId });
            return null;
        }
    }

    async deleteCachedConversation(conversationId) {
        try {
            const client = redisConfig.getClient();
            const key = `${this.conversationCachePrefix}${conversationId}`;
            const result = await client.del(key);

            logger.debug('📟 REDIS: Cached conversation deleted', { conversationId, deleted: result > 0 });
            return result > 0;
        } catch (error) {
            logger.logError('REDIS_DELETE_CACHED_CONVERSATION', error, { conversationId });
            return false;
        }
    }

    async setTempData(key, data, expireSeconds = 300) {
        try {
            const client = redisConfig.getClient();
            const fullKey = `${this.tempDataPrefix}${key}`;

            await client.set(fullKey, JSON.stringify(data), { EX: expireSeconds });

            logger.debug('📟 REDIS: Temp data stored', { key, expireSeconds });
            return true;
        } catch (error) {
            logger.logError('REDIS_SET_TEMP_DATA', error, { key });
            throw error;
        }
    }

    async getTempData(key) {
        try {
            const client = redisConfig.getClient();
            const fullKey = `${this.tempDataPrefix}${key}`;
            const data = await client.get(fullKey);

            if (data) {
                const parsed = JSON.parse(data);
                logger.debug('📟 REDIS: Temp data retrieved', { key });
                return parsed;
            }

            logger.debug('📟 REDIS: Temp data not found', { key });
            return null;
        } catch (error) {
            logger.logError('REDIS_GET_TEMP_DATA', error, { key });
            return null;
        }
    }

    async deleteTempData(key) {
        try {
            const client = redisConfig.getClient();
            const fullKey = `${this.tempDataPrefix}${key}`;
            const result = await client.del(fullKey);

            logger.debug('📟 REDIS: Temp data deleted', { key, deleted: result > 0 });
            return result > 0;
        } catch (error) {
            logger.logError('REDIS_DELETE_TEMP_DATA', error, { key });
            return false;
        }
    }

    async clearAllOnlineUsers() {
        try {
            const client = redisConfig.getClient();
            await client.del(this.onlineUsersKey);

            logger.info('📟 REDIS: All online users cleared');
            return true;
        } catch (error) {
            logger.logError('REDIS_CLEAR_ONLINE_USERS', error);
            return false;
        }
    }

    async getRedisInfo() {
        try {
            const client = redisConfig.getClient();
            const info = await client.info('memory');

            return {
                connected: redisConfig.isReady(),
                memory: info
            };
        } catch (error) {
            logger.logError('REDIS_GET_INFO', error);
            return {
                connected: false,
                memory: null
            };
        }
    }
}

module.exports = new RedisService();
