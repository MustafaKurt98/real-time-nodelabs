const Message = require('../models/Message');
const Conversation = require('../models/Conversation');
const AppError = require('../utils/AppError');
const logger = require('../utils/logger');
const searchService = require('./searchService');

class MessageService {
    async sendMessage(senderId, recipientId, content) {
        logger.logMessage('SERVICE_SEND_START', senderId, recipientId, { contentLength: content.length });

        let conversation = await this.findOrCreateConversation(senderId, recipientId);
        logger.logDatabase('CONVERSATION_FOUND_OR_CREATED', 'Conversation', {
            conversationId: conversation._id,
            isNew: conversation.isNew || false
        });

        const message = await Message.create({
            conversationId: conversation._id,
            sender: senderId,
            content: content.trim()
        });

        logger.logDatabase('CREATE', 'Message', {
            messageId: message._id,
            conversationId: conversation._id,
            senderId,
            recipientId
        });

        await message.populate('sender', 'username email');

        conversation.lastMessage = message._id;
        conversation.updatedAt = new Date();
        await conversation.save();

        try {
            await searchService.indexMessage(message);
            await conversation.populate('participants', 'username email');
            await searchService.indexConversation(conversation);
        } catch (error) {
            logger.logError('ELASTICSEARCH_INDEX_MESSAGE', error);
        }

        logger.logMessage('SERVICE_SEND_SUCCESS', senderId, recipientId, {
            messageId: message._id,
            conversationId: conversation._id
        });

        return message;
    }

    async findOrCreateConversation(user1Id, user2Id) {
        let conversation = await Conversation.findOne({
            participants: { $all: [user1Id, user2Id] }
        });

        if (!conversation) {
            conversation = await Conversation.create({
                participants: [user1Id, user2Id]
            });
        }

        return conversation;
    }

    async getConversations(userId) {
        const conversations = await Conversation.find({
            participants: userId
        })
            .populate('participants', 'username email')
            .populate({
                path: 'lastMessage',
                populate: {
                    path: 'sender',
                    select: 'username email'
                }
            })
            .sort({ updatedAt: -1 });

        return conversations;
    }

    async getMessages(conversationId, userId, page = 1, limit = 50) {
        const conversation = await Conversation.findById(conversationId);

        if (!conversation) {
            throw new AppError('Konuşma bulunamadı', 404);
        }

        if (!conversation.participants.includes(userId)) {
            throw new AppError('Bu konuşmaya erişim yetkiniz yok', 403);
        }

        const skip = (page - 1) * limit;

        const messages = await Message.find({ conversationId })
            .populate('sender', 'username email')
            .sort({ createdAt: -1 })
            .skip(skip)
            .limit(limit);

        const totalMessages = await Message.countDocuments({ conversationId });

        return {
            messages: messages.reverse(),
            pagination: {
                currentPage: page,
                totalPages: Math.ceil(totalMessages / limit),
                totalMessages,
                hasNext: page < Math.ceil(totalMessages / limit),
                hasPrev: page > 1
            }
        };
    }

    async markAsRead(messageId, userId) {
        const message = await Message.findById(messageId);

        if (!message) {
            throw new AppError('Mesaj bulunamadı', 404);
        }

        const conversation = await Conversation.findById(message.conversationId);
        if (!conversation.participants.includes(userId)) {
            throw new AppError('Bu mesaja erişim yetkiniz yok', 403);
        }

        if (!message.readBy.includes(userId)) {
            message.readBy.push(userId);
            await message.save();
        }

        return message;
    }

    async getConversationWithUser(currentUserId, targetUserId) {
        const conversation = await this.findOrCreateConversation(currentUserId, targetUserId);

        await conversation.populate('participants', 'username email');
        await conversation.populate({
            path: 'lastMessage',
            populate: {
                path: 'sender',
                select: 'username email'
            }
        });

        return conversation;
    }
}

module.exports = new MessageService();
