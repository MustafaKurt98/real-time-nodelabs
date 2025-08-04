const swaggerJsdoc = require('swagger-jsdoc');
const swaggerUi = require('swagger-ui-express');

const options = {
    definition: {
        openapi: '3.0.0',
        info: {
            title: 'Real-Time Mesajlaşma Sistemi API',
            version: '1.0.0',
            description: `
                Bu API, kullanıcıların birbiriyle gerçek zamanlı mesajlaşabileceği modern bir sistem için geliştirilmiştir.
                
                ## Özellikler
                - **JWT Authentication**: Güvenli kimlik doğrulama sistemi
                - **Real-time Messaging**: Socket.IO ile anlık mesajlaşma
                - **Auto Messaging**: RabbitMQ + Cron Jobs ile otomatik mesaj sistemi
                - **Redis Caching**: Online kullanıcı takibi ve performans optimizasyonu
                - **MongoDB**: NoSQL veritabanı entegrasyonu
                
                ## Kullanım
                1. \`/api/auth/register\` ile kayıt olun
                2. \`/api/auth/login\` ile giriş yapın
                3. Dönen JWT token'ı Authorization header'ında kullanın
                4. Socket.IO ile gerçek zamanlı mesajlaşmaya başlayın
            `,
            contact: {
                name: 'Real-Time Messaging System',
                email: 'developer@realtimemessaging.com'
            },
            license: {
                name: 'MIT',
                url: 'https://opensource.org/licenses/MIT'
            }
        },
        servers: [
            {
                url: 'http://localhost:3000',
                description: 'Development Server'
            },
            {
                url: 'https://api.realtimemessaging.com',
                description: 'Production Server'
            }
        ],
        components: {
            securitySchemes: {
                bearerAuth: {
                    type: 'http',
                    scheme: 'bearer',
                    bearerFormat: 'JWT',
                    description: 'JWT Authorization header. Format: "Bearer {token}"'
                }
            },
            schemas: {
                User: {
                    type: 'object',
                    properties: {
                        _id: {
                            type: 'string',
                            description: 'Kullanıcı ID',

                        },
                        username: {
                            type: 'string',
                            description: 'Kullanıcı adı',

                        },
                        email: {
                            type: 'string',
                            format: 'email',
                            description: 'E-posta adresi',

                        },
                        isActive: {
                            type: 'boolean',
                            description: 'Kullanıcı aktif durumu',

                        },
                        createdAt: {
                            type: 'string',
                            format: 'date-time',
                            description: 'Oluşturulma tarihi'
                        }
                    }
                },
                Message: {
                    type: 'object',
                    properties: {
                        _id: {
                            type: 'string',
                            description: 'Mesaj ID'
                        },
                        conversationId: {
                            type: 'string',
                            description: 'Konuşma ID'
                        },
                        sender: {
                            $ref: '#/components/schemas/User'
                        },
                        content: {
                            type: 'string',
                            description: 'Mesaj içeriği',

                        },
                        messageType: {
                            type: 'string',
                            enum: ['text', 'image', 'file'],
                            description: 'Mesaj tipi',

                        },
                        readBy: {
                            type: 'array',
                            items: {
                                type: 'object',
                                properties: {
                                    userId: { type: 'string' },
                                    readAt: { type: 'string', format: 'date-time' }
                                }
                            },
                            description: 'Mesajı okuyan kullanıcılar'
                        },
                        createdAt: {
                            type: 'string',
                            format: 'date-time',
                            description: 'Oluşturulma tarihi'
                        }
                    }
                },
                Conversation: {
                    type: 'object',
                    properties: {
                        _id: {
                            type: 'string',
                            description: 'Konuşma ID'
                        },
                        participants: {
                            type: 'array',
                            items: {
                                $ref: '#/components/schemas/User'
                            },
                            description: 'Konuşma katılımcıları'
                        },
                        lastMessage: {
                            $ref: '#/components/schemas/Message'
                        },
                        createdAt: {
                            type: 'string',
                            format: 'date-time',
                            description: 'Oluşturulma tarihi'
                        },
                        updatedAt: {
                            type: 'string',
                            format: 'date-time',
                            description: 'Son güncelleme tarihi'
                        }
                    }
                },
                LoginRequest: {
                    type: 'object',
                    required: ['email', 'password'],
                    properties: {
                        email: {
                            type: 'string',
                            format: 'email',
                            description: 'E-posta adresi',

                        },
                        password: {
                            type: 'string',
                            description: 'Şifre',

                        }
                    }
                },
                RegisterRequest: {
                    type: 'object',
                    required: ['username', 'email', 'password'],
                    properties: {
                        username: {
                            type: 'string',
                            description: 'Kullanıcı adı (3-30 karakter)',

                        },
                        email: {
                            type: 'string',
                            format: 'email',
                            description: 'E-posta adresi',

                        },
                        password: {
                            type: 'string',
                            minLength: 6,
                            description: 'Şifre (minimum 6 karakter)',

                        }
                    }
                },
                SendMessageRequest: {
                    type: 'object',
                    required: ['recipientId', 'content'],
                    properties: {
                        recipientId: {
                            type: 'string',
                            description: 'Alıcının kullanıcı ID\'si',

                        },
                        content: {
                            type: 'string',
                            description: 'Mesaj içeriği',

                        },
                        messageType: {
                            type: 'string',
                            enum: ['text', 'image', 'file'],
                            description: 'Mesaj tipi',

                        }
                    }
                },
                SuccessResponse: {
                    type: 'object',
                    properties: {
                        status: {
                            type: 'string',

                        },
                        message: {
                            type: 'string',

                        },
                        data: {
                            type: 'object',
                            description: 'Yanıt verisi'
                        }
                    }
                },
                ErrorResponse: {
                    type: 'object',
                    properties: {
                        status: {
                            type: 'string',

                        },
                        message: {
                            type: 'string',

                        },
                        error: {
                            type: 'object',
                            properties: {
                                statusCode: {
                                    type: 'integer',

                                },
                                status: {
                                    type: 'string',

                                }
                            }
                        }
                    }
                }
            }
        },
        security: [
            {
                bearerAuth: []
            }
        ],
        tags: [
            {
                name: 'Authentication',
                description: 'Kimlik doğrulama işlemleri'
            },
            {
                name: 'Users',
                description: 'Kullanıcı yönetimi'
            },
            {
                name: 'Messages',
                description: 'Mesajlaşma işlemleri'
            },

        ]
    },
    apis: [
        './routes/*.js',
        './app.js'
    ]
};

const specs = swaggerJsdoc(options);

module.exports = {
    specs,
    swaggerUi,
    serve: swaggerUi.serve,
    setup: swaggerUi.setup(specs, {
        explorer: true,
        customCss: `
            .swagger-ui .topbar { display: none }
            .swagger-ui .info hgroup.main h2 { color: #3b82f6 }
        `,
        customSiteTitle: 'Real-Time Messaging API Docs'
    })
};