const elasticsearchConfig = require('../config/elasticsearch');
const logger = require('../utils/logger');

class SearchService {
    constructor() {
        this.client = null;
        this.indices = null;
    }

    async initialize() {
        this.client = elasticsearchConfig.getClient();
        this.indices = elasticsearchConfig.getIndices();
    }

    async indexMessage(message) {
        if (!elasticsearchConfig.isReady()) {
            logger.warn('📊 SEARCH: Elasticsearch bağlantısı yok, mesaj indekslenemedi');
            return false;
        }

        try {
            const Conversation = require('../models/Conversation');
            const conversation = await Conversation.findById(message.conversationId).populate('participants');

            const participants = conversation
                ? conversation.participants.map(p => p._id.toString())
                : [message.sender._id.toString()];

            const doc = {
                messageId: message._id.toString(),
                conversationId: message.conversationId.toString(),
                senderId: message.sender._id.toString(),
                senderUsername: message.sender.username,
                content: message.content,
                messageType: message.messageType || 'text',
                readBy: message.readBy || [],
                createdAt: message.createdAt,
                participants: participants
            };

            await this.client.index({
                index: this.indices.messages,
                id: message._id.toString(),
                body: doc
            });

            logger.info(`📊 SEARCH: Mesaj indekslendi - ID: ${message._id}`);
            return true;
        } catch (error) {
            logger.logError('SEARCH_INDEX_MESSAGE', error);
            return false;
        }
    }

    async indexConversation(conversation) {
        if (!elasticsearchConfig.isReady()) {
            logger.warn('📊 SEARCH: Elasticsearch bağlantısı yok, konuşma indekslenemedi');
            return false;
        }

        try {
            const doc = {
                conversationId: conversation._id.toString(),
                participants: conversation.participants.map(p => ({
                    userId: p._id.toString(),
                    username: p.username
                })),
                lastMessageContent: conversation.lastMessage?.content || '',
                createdAt: conversation.createdAt,
                updatedAt: conversation.updatedAt
            };

            await this.client.index({
                index: this.indices.conversations,
                id: conversation._id.toString(),
                body: doc
            });

            logger.info(`📊 SEARCH: Konuşma indekslendi - ID: ${conversation._id}`);
            return true;
        } catch (error) {
            logger.logError('SEARCH_INDEX_CONVERSATION', error);
            return false;
        }
    }

    async indexUser(user) {
        if (!elasticsearchConfig.isReady()) {
            logger.warn('📊 SEARCH: Elasticsearch bağlantısı yok, kullanıcı indekslenemedi');
            return false;
        }

        try {
            const doc = {
                userId: user._id.toString(),
                username: user.username,
                email: user.email,
                isActive: user.isActive !== false,
                createdAt: user.createdAt
            };

            await this.client.index({
                index: this.indices.users,
                id: user._id.toString(),
                body: doc
            });

            logger.info(`📊 SEARCH: Kullanıcı indekslendi - ID: ${user._id}`);
            return true;
        } catch (error) {
            logger.logError('SEARCH_INDEX_USER', error);
            return false;
        }
    }

    async searchMessages(query, userId, options = {}) {
        if (!elasticsearchConfig.isReady()) {
            throw new Error('Elasticsearch bağlantısı mevcut değil');
        }

        try {
            const { page = 1, limit = 20, conversationId = null } = options;
            const from = (page - 1) * limit;

            const searchBody = {
                from,
                size: limit,
                query: {
                    bool: {
                        must: [
                            {
                                bool: {
                                    should: [
                                        {
                                            multi_match: {
                                                query: query.toLowerCase(),
                                                fields: ['content^3', 'senderUsername^2'],
                                                type: 'best_fields',
                                                fuzziness: 'AUTO',
                                                operator: 'or'
                                            }
                                        },
                                        {
                                            wildcard: {
                                                content: `*${query.toLowerCase()}*`
                                            }
                                        },
                                        {
                                            match_phrase: {
                                                content: {
                                                    query: query.toLowerCase(),
                                                    boost: 2
                                                }
                                            }
                                        }
                                    ],
                                    minimum_should_match: 1
                                }
                            },
                            {
                                terms: {
                                    participants: [userId]
                                }
                            }
                        ]
                    }
                },
                sort: [
                    { createdAt: { order: 'desc' } }
                ],
                highlight: {
                    fields: {
                        content: {
                            pre_tags: ['<mark>'],
                            post_tags: ['</mark>']
                        }
                    }
                }
            };

            if (conversationId) {
                searchBody.query.bool.must.push({
                    term: { conversationId }
                });
            }

            const result = await this.client.search({
                index: this.indices.messages,
                body: searchBody
            });

            const messages = result.hits.hits.map(hit => ({
                ...hit._source,
                highlights: hit.highlight
            }));

            logger.info(`📊 SEARCH: Mesaj arama tamamlandı - Query: "${query}", Sonuç: ${messages.length}`);

            return {
                messages,
                total: result.hits.total.value,
                page,
                limit,
                totalPages: Math.ceil(result.hits.total.value / limit)
            };
        } catch (error) {
            logger.logError('SEARCH_MESSAGES', error);
            throw error;
        }
    }

    async searchUsers(query, currentUserId, options = {}) {
        if (!elasticsearchConfig.isReady()) {
            throw new Error('Elasticsearch bağlantısı mevcut değil');
        }

        try {
            const { page = 1, limit = 20 } = options;
            const from = (page - 1) * limit;

            const result = await this.client.search({
                index: this.indices.users,
                body: {
                    from,
                    size: limit,
                    query: {
                        bool: {
                            must: [
                                {
                                    multi_match: {
                                        query,
                                        fields: ['username^2', 'email'],
                                        type: 'best_fields',
                                        fuzziness: 'AUTO'
                                    }
                                },
                                {
                                    term: { isActive: true }
                                }
                            ],
                            must_not: [
                                {
                                    term: { userId: currentUserId }
                                }
                            ]
                        }
                    },
                    sort: [
                        { username: { order: 'asc' } }
                    ],
                    highlight: {
                        fields: {
                            username: {
                                pre_tags: ['<mark>'],
                                post_tags: ['</mark>']
                            }
                        }
                    }
                }
            });

            const users = result.hits.hits.map(hit => ({
                ...hit._source,
                highlights: hit.highlight
            }));

            logger.info(`📊 SEARCH: Kullanıcı arama tamamlandı - Query: "${query}", Sonuç: ${users.length}`);

            return {
                users,
                total: result.hits.total.value,
                page,
                limit,
                totalPages: Math.ceil(result.hits.total.value / limit)
            };
        } catch (error) {
            logger.logError('SEARCH_USERS', error);
            throw error;
        }
    }

    async searchConversations(query, userId, options = {}) {
        if (!elasticsearchConfig.isReady()) {
            throw new Error('Elasticsearch bağlantısı mevcut değil');
        }

        try {
            const { page = 1, limit = 20 } = options;
            const from = (page - 1) * limit;

            const result = await this.client.search({
                index: this.indices.conversations,
                body: {
                    from,
                    size: limit,
                    query: {
                        bool: {
                            must: [
                                {
                                    multi_match: {
                                        query,
                                        fields: ['lastMessageContent', 'participants.username'],
                                        type: 'best_fields',
                                        fuzziness: 'AUTO'
                                    }
                                },
                                {
                                    nested: {
                                        path: 'participants',
                                        query: {
                                            term: { 'participants.userId': userId }
                                        }
                                    }
                                }
                            ]
                        }
                    },
                    sort: [
                        { updatedAt: { order: 'desc' } }
                    ],
                    highlight: {
                        fields: {
                            lastMessageContent: {
                                pre_tags: ['<mark>'],
                                post_tags: ['</mark>']
                            }
                        }
                    }
                }
            });

            const conversations = result.hits.hits.map(hit => ({
                ...hit._source,
                highlights: hit.highlight
            }));

            logger.info(`📊 SEARCH: Konuşma arama tamamlandı - Query: "${query}", Sonuç: ${conversations.length}`);

            return {
                conversations,
                total: result.hits.total.value,
                page,
                limit,
                totalPages: Math.ceil(result.hits.total.value / limit)
            };
        } catch (error) {
            logger.logError('SEARCH_CONVERSATIONS', error);
            throw error;
        }
    }

    async deleteMessage(messageId) {
        if (!elasticsearchConfig.isReady()) {
            return false;
        }

        try {
            await this.client.delete({
                index: this.indices.messages,
                id: messageId
            });

            logger.info(`📊 SEARCH: Mesaj silindi - ID: ${messageId}`);
            return true;
        } catch (error) {
            logger.logError('SEARCH_DELETE_MESSAGE', error);
            return false;
        }
    }

    async getSearchStats() {
        if (!elasticsearchConfig.isReady()) {
            return { error: 'Elasticsearch bağlantısı mevcut değil' };
        }

        try {
            const [messagesStats, conversationsStats, usersStats] = await Promise.all([
                this.client.count({ index: this.indices.messages }),
                this.client.count({ index: this.indices.conversations }),
                this.client.count({ index: this.indices.users })
            ]);

            return {
                elasticsearch: {
                    connected: true,
                    indices: {
                        messages: messagesStats.count,
                        conversations: conversationsStats.count,
                        users: usersStats.count
                    }
                }
            };
        } catch (error) {
            logger.logError('SEARCH_STATS', error);
            return { error: error.message };
        }
    }
}

const searchService = new SearchService();
module.exports = searchService;