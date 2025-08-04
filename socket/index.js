const { verifyToken } = require('../utils/jwt');
const User = require('../models/User');
const messageService = require('../services/messageService');
const logger = require('../utils/logger');
const redisService = require('../services/redisService');

const connectedUsers = new Map();

const socketAuth = async (socket, next) => {
    try {
        const token = socket.handshake.auth.token;

        if (!token) {
            logger.logSocket('AUTH_FAILED', null, { reason: 'no_token', socketId: socket.id });
            return next(new Error('Token bulunamadı'));
        }

        const decoded = verifyToken(token);
        const user = await User.findById(decoded.userId).select('-password');

        if (!user) {
            logger.logSocket('AUTH_FAILED', decoded.userId, { reason: 'user_not_found', socketId: socket.id });
            return next(new Error('Kullanıcı bulunamadı'));
        }

        socket.userId = user._id.toString();
        socket.user = user;

        logger.logSocket('AUTH_SUCCESS', user._id, { username: user.username, socketId: socket.id });
        next();
    } catch (error) {
        logger.logSocket('AUTH_FAILED', null, { reason: 'invalid_token', error: error.message, socketId: socket.id });
        next(new Error('Geçersiz token'));
    }
};

const socketHandler = (io) => {
    io.use(socketAuth);

    io.on('connection', async (socket) => {
        logger.logSocket('USER_CONNECTED', socket.userId, {
            username: socket.user.username,
            socketId: socket.id,
            totalConnected: connectedUsers.size + 1
        });

        connectedUsers.set(socket.userId, {
            socketId: socket.id,
            user: socket.user,
            connectedAt: new Date()
        });

        try {
            await redisService.setUserOnline(socket.userId, socket.id);
            logger.logSocket('REDIS_USER_ONLINE', socket.userId, {
                username: socket.user.username,
                socketId: socket.id
            });
        } catch (error) {
            logger.logError('REDIS_SET_ONLINE_FAILED', error, { userId: socket.userId });
        }

        connectedUsers.forEach((userInfo, userId) => {
            if (userId !== socket.userId) {
                socket.emit('user_online', {
                    userId: userId,
                    username: userInfo.user.username
                });
            }
        });

        socket.broadcast.emit('user_online', {
            userId: socket.userId,
            username: socket.user.username
        });

        logger.logSocket('USER_STATUS_BROADCAST', socket.userId, {
            action: 'online',
            username: socket.user.username
        });

        socket.on('join_room', (conversationId) => {
            socket.join(conversationId);
            logger.logSocket('ROOM_JOINED', socket.userId, {
                conversationId,
                username: socket.user.username
            });
        });

        socket.on('send_message', async (data) => {
            try {
                const { recipientId, content } = data;

                logger.logMessage('SEND_ATTEMPT', socket.userId, recipientId, {
                    contentLength: content?.length,
                    hasContent: !!content
                });

                if (!recipientId || !content) {
                    logger.logMessage('SEND_FAILED', socket.userId, recipientId, {
                        reason: 'missing_data',
                        hasRecipient: !!recipientId,
                        hasContent: !!content
                    });
                    socket.emit('error', { message: 'Alıcı ID ve mesaj içeriği gerekli' });
                    return;
                }

                const message = await messageService.sendMessage(
                    socket.userId,
                    recipientId,
                    content
                );

                const conversationId = message.conversationId.toString();

                socket.join(conversationId);
                logger.logSocket('SENDER_JOINED_ROOM', socket.userId, { conversationId });

                const recipientUser = connectedUsers.get(recipientId);
                if (recipientUser) {
                    io.sockets.sockets.get(recipientUser.socketId)?.join(conversationId);
                    logger.logSocket('RECIPIENT_JOINED_ROOM', recipientId, { conversationId, socketId: recipientUser.socketId });
                } else {
                    logger.logSocket('RECIPIENT_OFFLINE', recipientId, { conversationId });
                }

                io.to(conversationId).emit('message_received', {
                    message: message,
                    conversationId: conversationId
                });

                logger.logMessage('MESSAGE_BROADCAST', socket.userId, recipientId, {
                    conversationId,
                    messageId: message._id,
                    roomSize: io.sockets.adapter.rooms.get(conversationId)?.size || 0
                });

                if (recipientUser) {
                    io.to(recipientUser.socketId).emit('new_message_notification', {
                        message: message,
                        conversationId: conversationId,
                        sender: socket.user
                    });
                    logger.logMessage('NOTIFICATION_SENT', socket.userId, recipientId, {
                        conversationId,
                        messageId: message._id
                    });
                }

                logger.logMessage('SEND_SUCCESS', socket.userId, recipientId, {
                    conversationId,
                    messageId: message._id,
                    recipientOnline: !!recipientUser
                });

            } catch (error) {
                logger.logError('SOCKET_SEND_MESSAGE', error, {
                    senderId: socket.userId,
                    recipientId: data.recipientId
                });
                socket.emit('error', { message: 'Mesaj gönderilemedi: ' + error.message });
            }
        });

        socket.on('typing', (data) => {
            const { conversationId, isTyping } = data;
            socket.to(conversationId).emit('user_typing', {
                userId: socket.userId,
                username: socket.user.username,
                isTyping: isTyping
            });
        });

        socket.on('message_read', async (data) => {
            try {
                const { messageId } = data;
                await messageService.markAsRead(messageId, socket.userId);

                socket.broadcast.emit('message_read_update', {
                    messageId: messageId,
                    readBy: socket.userId
                });
            } catch (error) {
                console.error('Mark as read error:', error);
            }
        });

        socket.on('get_online_users', async () => {
            try {
                const onlineUserIds = await redisService.getOnlineUsers();
                const onlineUsers = [];

                for (const userId of onlineUserIds) {
                    const userInfo = connectedUsers.get(userId);
                    if (userInfo) {
                        onlineUsers.push({
                            userId: userInfo.user._id,
                            username: userInfo.user.username,
                            connectedAt: userInfo.connectedAt
                        });
                    } else {
                        await redisService.setUserOffline(userId);
                    }
                }

                socket.emit('online_users_list', onlineUsers);
                onlineUsers.forEach(user => {
                    if (user.userId !== socket.userId) {
                        socket.emit('user_online', {
                            userId: user.userId,
                            username: user.username
                        });
                    }
                });

                logger.logSocket('ONLINE_USERS_REQUESTED', socket.userId, {
                    requestedBy: socket.user.username,
                    onlineCount: onlineUsers.length
                });
            } catch (error) {
                logger.logError('GET_ONLINE_USERS_FAILED', error, { userId: socket.userId });
                socket.emit('online_users_list', []);
            }
        });

        socket.on('disconnect', async () => {
            logger.logSocket('USER_DISCONNECTED', socket.userId, {
                username: socket.user.username,
                socketId: socket.id,
                totalConnected: connectedUsers.size - 1
            });

            connectedUsers.delete(socket.userId);
            try {
                await redisService.setUserOffline(socket.userId, socket.id);
                logger.logSocket('REDIS_USER_OFFLINE', socket.userId, {
                    username: socket.user.username,
                    socketId: socket.id
                });
            } catch (error) {
                logger.logError('REDIS_SET_OFFLINE_FAILED', error, { userId: socket.userId });
            }

            socket.broadcast.emit('user_offline', {
                userId: socket.userId,
                username: socket.user.username
            });

            logger.logSocket('USER_STATUS_BROADCAST', socket.userId, {
                action: 'offline',
                username: socket.user.username
            });
        });

        socket.on('error', (error) => {
            console.error('Socket error:', error);
        });
    });
};

module.exports = socketHandler;
