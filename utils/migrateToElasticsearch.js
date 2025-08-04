const mongoose = require('mongoose');
const Message = require('../models/Message');
const Conversation = require('../models/Conversation');
const User = require('../models/User');
const searchService = require('../services/searchService');
const elasticsearchConfig = require('../config/elasticsearch');
const logger = require('./logger');

class ElasticsearchMigration {
    async migrateMessages() {
        try {
            logger.info('🚀 ELASTICSEARCH MIGRATION: Starting message migration...');

            if (!elasticsearchConfig.isReady()) {
                logger.error('❌ ELASTICSEARCH MIGRATION: Elasticsearch connection not ready');
                return false;
            }

            const messages = await Message.find({})
                .populate('sender', 'username email')
                .populate('conversationId')
                .sort({ createdAt: 1 });

            logger.info(`📊 ELASTICSEARCH MIGRATION: Found ${messages.length} messages to migrate`);

            let successCount = 0;
            let errorCount = 0;

            for (const message of messages) {
                try {
                    await searchService.indexMessage(message);
                    successCount++;

                    if (successCount % 10 === 0) {
                        logger.info(`📈 ELASTICSEARCH MIGRATION: Migrated ${successCount}/${messages.length} messages`);
                    }
                } catch (error) {
                    errorCount++;
                    logger.error(`❌ ELASTICSEARCH MIGRATION: Failed to index message ${message._id}`, error);
                }
            }

            logger.info(`✅ ELASTICSEARCH MIGRATION: Migration completed!`);
            logger.info(`📊 ELASTICSEARCH MIGRATION: Success: ${successCount}, Errors: ${errorCount}`);

            return { successCount, errorCount, total: messages.length };
        } catch (error) {
            logger.error('❌ ELASTICSEARCH MIGRATION: Migration failed', error);
            return false;
        }
    }

    async migrateConversations() {
        try {
            logger.info('🚀 ELASTICSEARCH MIGRATION: Starting conversation migration...');

            const conversations = await Conversation.find({})
                .populate('participants', 'username email')
                .populate('lastMessage');

            logger.info(`📊 ELASTICSEARCH MIGRATION: Found ${conversations.length} conversations to migrate`);

            let successCount = 0;
            let errorCount = 0;

            for (const conversation of conversations) {
                try {
                    await searchService.indexConversation(conversation);
                    successCount++;
                } catch (error) {
                    errorCount++;
                    logger.error(`❌ ELASTICSEARCH MIGRATION: Failed to index conversation ${conversation._id}`, error);
                }
            }

            logger.info(`✅ ELASTICSEARCH MIGRATION: Conversation migration completed!`);
            logger.info(`📊 ELASTICSEARCH MIGRATION: Success: ${successCount}, Errors: ${errorCount}`);

            return { successCount, errorCount, total: conversations.length };
        } catch (error) {
            logger.error('❌ ELASTICSEARCH MIGRATION: Conversation migration failed', error);
            return false;
        }
    }

    async migrateUsers() {
        try {
            logger.info('🚀 ELASTICSEARCH MIGRATION: Starting user migration...');

            const users = await User.find({});
            logger.info(`📊 ELASTICSEARCH MIGRATION: Found ${users.length} users to migrate`);

            let successCount = 0;
            let errorCount = 0;

            for (const user of users) {
                try {
                    await searchService.indexUser(user);
                    successCount++;
                } catch (error) {
                    errorCount++;
                    logger.error(`❌ ELASTICSEARCH MIGRATION: Failed to index user ${user._id}`, error);
                }
            }

            logger.info(`✅ ELASTICSEARCH MIGRATION: User migration completed!`);
            logger.info(`📊 ELASTICSEARCH MIGRATION: Success: ${successCount}, Errors: ${errorCount}`);

            return { successCount, errorCount, total: users.length };
        } catch (error) {
            logger.error('❌ ELASTICSEARCH MIGRATION: User migration failed', error);
            return false;
        }
    }

    async migrateAll() {
        logger.info('🎯 ELASTICSEARCH MIGRATION: Starting full migration...');

        const results = {
            users: await this.migrateUsers(),
            conversations: await this.migrateConversations(),
            messages: await this.migrateMessages()
        };

        logger.info('🎉 ELASTICSEARCH MIGRATION: Full migration completed!', results);
        return results;
    }

    async checkIndexCounts() {
        try {
            const esClient = elasticsearchConfig.getClient();
            const indices = elasticsearchConfig.getIndices();

            const messageCount = await esClient.count({ index: indices.messages });
            const conversationCount = await esClient.count({ index: indices.conversations });
            const userCount = await esClient.count({ index: indices.users });

            const counts = {
                messages: messageCount.count,
                conversations: conversationCount.count,
                users: userCount.count
            };

            logger.info('📊 ELASTICSEARCH INDEX COUNTS:', counts);
            return counts;
        } catch (error) {
            logger.error('❌ ELASTICSEARCH MIGRATION: Failed to check index counts', error);
            return null;
        }
    }
}

module.exports = new ElasticsearchMigration();