const { Client } = require('@elastic/elasticsearch');
const logger = require('../utils/logger');

class ElasticsearchConfig {
    constructor() {
        this.client = null;
        this.isConnected = false;
        this.indices = {
            messages: 'realtime-messages',
            conversations: 'realtime-conversations',
            users: 'realtime-users'
        };
    }

    async connect() {
        try {
            this.client = new Client({
                node: process.env.ELASTICSEARCH_URL || 'http://localhost:9200',
                requestTimeout: 60000,
                pingTimeout: 3000,
                maxRetries: 3
            });

            const health = await this.client.cluster.health();
            this.isConnected = true;

            logger.info(`📊 ELASTICSEARCH: Bağlantı başarılı - Status: ${health.status}`);

            await this.createIndices();
            return true;
        } catch (error) {
            logger.logError('ELASTICSEARCH_CONNECTION', error);
            this.isConnected = false;
            return false;
        }
    }

    async createIndices() {
        try {
            await this.createMessagesIndex();
            await this.createConversationsIndex();
            await this.createUsersIndex();
            logger.info('📊 ELASTICSEARCH: Tüm indeksler oluşturuldu');
        } catch (error) {
            logger.logError('ELASTICSEARCH_INDICES', error);
        }
    }

    async createMessagesIndex() {
        const indexName = this.indices.messages;

        const exists = await this.client.indices.exists({ index: indexName });
        if (exists) {
            logger.info(`📊 ELASTICSEARCH: ${indexName} indeksi zaten mevcut`);
            return;
        }

        await this.client.indices.create({
            index: indexName,
            body: {
                settings: {
                    number_of_shards: 1,
                    number_of_replicas: 0,
                    analysis: {
                        analyzer: {
                            turkish_analyzer: {
                                type: 'standard'
                            }
                        }
                    }
                },
                mappings: {
                    properties: {
                        messageId: {
                            type: 'keyword'
                        },
                        conversationId: {
                            type: 'keyword'
                        },
                        senderId: {
                            type: 'keyword'
                        },
                        senderUsername: {
                            type: 'text',
                            analyzer: 'turkish_analyzer'
                        },
                        content: {
                            type: 'text',
                            analyzer: 'turkish_analyzer',
                            search_analyzer: 'turkish_analyzer'
                        },
                        messageType: {
                            type: 'keyword'
                        },
                        readBy: {
                            type: 'nested',
                            properties: {
                                userId: { type: 'keyword' },
                                readAt: { type: 'date' }
                            }
                        },
                        createdAt: {
                            type: 'date'
                        },
                        participants: {
                            type: 'keyword'
                        }
                    }
                }
            }
        });

        logger.info(`📊 ELASTICSEARCH: ${indexName} indeksi oluşturuldu`);
    }

    async createConversationsIndex() {
        const indexName = this.indices.conversations;

        const exists = await this.client.indices.exists({ index: indexName });
        if (exists) return;

        await this.client.indices.create({
            index: indexName,
            body: {
                settings: {
                    number_of_shards: 1,
                    number_of_replicas: 0,
                    analysis: {
                        analyzer: {
                            turkish_analyzer: {
                                type: 'standard'
                            }
                        }
                    }
                },
                mappings: {
                    properties: {
                        conversationId: {
                            type: 'keyword'
                        },
                        participants: {
                            type: 'nested',
                            properties: {
                                userId: { type: 'keyword' },
                                username: {
                                    type: 'text',
                                    analyzer: 'turkish_analyzer'
                                }
                            }
                        },
                        lastMessageContent: {
                            type: 'text',
                            analyzer: 'turkish_analyzer'
                        },
                        createdAt: {
                            type: 'date'
                        },
                        updatedAt: {
                            type: 'date'
                        }
                    }
                }
            }
        });

        logger.info(`📊 ELASTICSEARCH: ${indexName} indeksi oluşturuldu`);
    }

    async createUsersIndex() {
        const indexName = this.indices.users;

        const exists = await this.client.indices.exists({ index: indexName });
        if (exists) return;

        await this.client.indices.create({
            index: indexName,
            body: {
                settings: {
                    number_of_shards: 1,
                    number_of_replicas: 0,
                    analysis: {
                        analyzer: {
                            turkish_analyzer: {
                                type: 'standard'
                            }
                        }
                    }
                },
                mappings: {
                    properties: {
                        userId: {
                            type: 'keyword'
                        },
                        username: {
                            type: 'text',
                            analyzer: 'turkish_analyzer'
                        },
                        email: {
                            type: 'keyword'
                        },
                        isActive: {
                            type: 'boolean'
                        },
                        createdAt: {
                            type: 'date'
                        }
                    }
                }
            }
        });

        logger.info(`📊 ELASTICSEARCH: ${indexName} indeksi oluşturuldu`);
    }

    async disconnect() {
        if (this.client) {
            try {
                await this.client.close();
                this.isConnected = false;
                logger.info('📊 ELASTICSEARCH: Bağlantı kapatıldı');
            } catch (error) {
                logger.logError('ELASTICSEARCH_DISCONNECT', error);
            }
        }
    }

    getClient() {
        return this.client;
    }

    isReady() {
        return this.isConnected && !!this.client;
    }

    getIndices() {
        return this.indices;
    }
}

const elasticsearchConfig = new ElasticsearchConfig();
module.exports = elasticsearchConfig;