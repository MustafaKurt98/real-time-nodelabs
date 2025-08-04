const express = require('express');
const router = express.Router();
const messageService = require('../services/messageService');
const authMiddleware = require('../middleware/authMiddleware');
const {
    validateSendMessage,
    validateConversationId,
    validateMessageId
} = require('../middleware/validateMiddleware');

const asyncHandler = (fn) => (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
};

/**
 * @swagger
 * /api/messages/send:
 *   post:
 *     summary: Mesaj Gönder
 *     description: Belirtilen kullanıcıya mesaj gönderir
 *     tags: [Messages]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/SendMessageRequest'
 *     responses:
 *       201:
 *         description: Mesaj başarıyla gönderildi
 *         content:
 *           application/json:
 *             schema:
 *               allOf:
 *                 - $ref: '#/components/schemas/SuccessResponse'
 *                 - type: object
 *                   properties:
 *                     data:
 *                       type: object
 *                       properties:
 *                         message:
 *                           $ref: '#/components/schemas/Message'
 *       400:
 *         description: Geçersiz veri
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       401:
 *         description: Yetkisiz erişim
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       404:
 *         description: Kullanıcı bulunamadı
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 */
router.post('/send', authMiddleware, validateSendMessage, asyncHandler(async (req, res) => {
    const { recipientId, content } = req.body;
    const senderId = req.user._id;

    const message = await messageService.sendMessage(senderId, recipientId, content);

    if (global.io) {
        const conversationId = message.conversationId.toString();

        global.io.to(conversationId).emit('message_received', {
            message: message,
            conversationId: conversationId
        });


    }

    res.status(201).json({
        status: 'success',
        message: 'Mesaj başarıyla gönderildi',
        data: { message }
    });
}));

/**
 * @swagger
 * /api/messages/conversations:
 *   get:
 *     summary: Konuşma Listesi
 *     description: Kullanıcının tüm konuşmalarını listeler
 *     tags: [Messages]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Konuşma listesi başarıyla getirildi
 *         content:
 *           application/json:
 *             schema:
 *               allOf:
 *                 - $ref: '#/components/schemas/SuccessResponse'
 *                 - type: object
 *                   properties:
 *                     data:
 *                       type: object
 *                       properties:
 *                         conversations:
 *                           type: array
 *                           items:
 *                             $ref: '#/components/schemas/Conversation'
 *       401:
 *         description: Yetkisiz erişim
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 */
router.get('/conversations', authMiddleware, asyncHandler(async (req, res) => {
    const userId = req.user._id;
    const conversations = await messageService.getConversations(userId);

    res.json({
        status: 'success',
        data: { conversations }
    });
}));

/**
 * @swagger
 * /api/messages/conversations/{conversationId}:
 *   get:
 *     summary: Konuşma Mesajları
 *     description: Belirli bir konuşmanın tüm mesajlarını getirir
 *     tags: [Messages]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: conversationId
 *         required: true
 *         description: Konuşma ID'si
 *         schema:
 *           type: string
 *
 *     responses:
 *       200:
 *         description: Konuşma mesajları başarıyla getirildi
 *         content:
 *           application/json:
 *             schema:
 *               allOf:
 *                 - $ref: '#/components/schemas/SuccessResponse'
 *                 - type: object
 *                   properties:
 *                     data:
 *                       type: object
 *                       properties:
 *                         messages:
 *                           type: array
 *                           items:
 *                             $ref: '#/components/schemas/Message'
 *       400:
 *         description: Geçersiz konuşma ID
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       401:
 *         description: Yetkisiz erişim
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       404:
 *         description: Konuşma bulunamadı
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 */
router.get('/conversations/:conversationId', authMiddleware, validateConversationId, asyncHandler(async (req, res) => {
    const { conversationId } = req.params;
    const userId = req.user._id;

    const messages = await messageService.getMessages(conversationId, userId);

    res.json({
        status: 'success',
        data: { messages }
    });
}));

/**
 * @swagger
 * /api/messages/{messageId}/read:
 *   patch:
 *     summary: Mesajı Okundu Olarak İşaretle
 *     description: Belirli bir mesajı okundu olarak işaretler
 *     tags: [Messages]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: messageId
 *         required: true
 *         description: Mesaj ID'si
 *         schema:
 *           type: string
 *
 *     responses:
 *       200:
 *         description: Mesaj başarıyla okundu olarak işaretlendi
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/SuccessResponse'
 *       400:
 *         description: Geçersiz mesaj ID
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       401:
 *         description: Yetkisiz erişim
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       404:
 *         description: Mesaj bulunamadı
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 */
router.patch('/:messageId/read', authMiddleware, validateMessageId, asyncHandler(async (req, res) => {
    const { messageId } = req.params;
    const userId = req.user._id;

    await messageService.markAsRead(messageId, userId);

    res.json({
        status: 'success',
        message: 'Mesaj okundu olarak işaretlendi'
    });
}));

/**
 * @swagger
 * /api/messages/conversation-with/{userId}:
 *   get:
 *     summary: Kullanıcı ile Konuşma
 *     description: Belirli bir kullanıcı ile olan konuşmayı getirir
 *     tags: [Messages]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: userId
 *         required: true
 *         description: Diğer kullanıcının ID'si
 *         schema:
 *           type: string
 *
 *     responses:
 *       200:
 *         description: Konuşma başarıyla getirildi
 *         content:
 *           application/json:
 *             schema:
 *               allOf:
 *                 - $ref: '#/components/schemas/SuccessResponse'
 *                 - type: object
 *                   properties:
 *                     data:
 *                       type: object
 *                       properties:
 *                         conversation:
 *                           $ref: '#/components/schemas/Conversation'
 *       400:
 *         description: Geçersiz kullanıcı ID
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       401:
 *         description: Yetkisiz erişim
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       404:
 *         description: Kullanıcı bulunamadı
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 */
router.get('/conversation-with/:userId', authMiddleware, asyncHandler(async (req, res) => {
    const { userId } = req.params;
    const currentUserId = req.user._id;

    const conversation = await messageService.getConversationWithUser(currentUserId, userId);

    res.json({
        status: 'success',
        data: { conversation }
    });
}));

module.exports = router;