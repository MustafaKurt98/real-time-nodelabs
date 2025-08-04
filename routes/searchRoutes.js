const express = require('express');
const router = express.Router();
const searchService = require('../services/searchService');
const authMiddleware = require('../middleware/authMiddleware');
const migrationService = require('../utils/migrateToElasticsearch');

const asyncHandler = (fn) => (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
};

/**
 * @swagger
 * /api/search/messages:
 *   get:
 *     summary: Mesaj Arama
 *     description: Kullanıcının mesajları arasında arama yapar
 *     tags: [Search]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: q
 *         required: true
 *         description: Arama sorgusu
 *         schema:
 *           type: string
 *
 *       - in: query
 *         name: page
 *         description: Sayfa numarası
 *         schema:
 *           type: integer
 *           default: 1
 *       - in: query
 *         name: limit
 *         description: Sayfa başına sonuç sayısı
 *         schema:
 *           type: integer
 *           default: 20
 *       - in: query
 *         name: conversationId
 *         description: Belirli bir konuşmada arama yap
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Arama sonuçları başarıyla getirildi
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
 *                             type: object
 *                             properties:
 *                               messageId:
 *                                 type: string
 *                               content:
 *                                 type: string
 *                               senderUsername:
 *                                 type: string
 *                               createdAt:
 *                                 type: string
 *                                 format: date-time
 *                               highlights:
 *                                 type: object
 *                                 description: Vurgulanan metin parçaları
 *                         total:
 *                           type: integer
 *                         page:
 *                           type: integer
 *                         totalPages:
 *                           type: integer
 *       400:
 *         description: Geçersiz arama sorgusu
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
 */
router.get('/messages', authMiddleware, asyncHandler(async (req, res) => {
    const { q, page = 1, limit = 20, conversationId } = req.query;
    const userId = req.user._id.toString();

    if (!q || q.trim().length < 2) {
        return res.status(400).json({
            status: 'error',
            message: 'Arama sorgusu en az 2 karakter olmalıdır'
        });
    }

    const options = {
        page: parseInt(page),
        limit: parseInt(limit),
        conversationId
    };

    const results = await searchService.searchMessages(q.trim(), userId, options);

    res.json({
        status: 'success',
        message: `"${q}" için ${results.total} sonuç bulundu`,
        data: results
    });
}));

/**
 * @swagger
 * /api/search/users:
 *   get:
 *     summary: Kullanıcı Arama
 *     description: Kullanıcılar arasında arama yapar
 *     tags: [Search]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: q
 *         required: true
 *         description: Arama sorgusu
 *         schema:
 *           type: string
 *
 *       - in: query
 *         name: page
 *         description: Sayfa numarası
 *         schema:
 *           type: integer
 *           default: 1
 *       - in: query
 *         name: limit
 *         description: Sayfa başına sonuç sayısı
 *         schema:
 *           type: integer
 *           default: 20
 *     responses:
 *       200:
 *         description: Kullanıcı arama sonuçları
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
 *                         users:
 *                           type: array
 *                           items:
 *                             type: object
 *                             properties:
 *                               userId:
 *                                 type: string
 *                               username:
 *                                 type: string
 *                               email:
 *                                 type: string
 *                               highlights:
 *                                 type: object
 *                         total:
 *                           type: integer
 *                         page:
 *                           type: integer
 *                         totalPages:
 *                           type: integer
 *       400:
 *         description: Geçersiz arama sorgusu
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
 */
router.get('/users', authMiddleware, asyncHandler(async (req, res) => {
    const { q, page = 1, limit = 20 } = req.query;
    const currentUserId = req.user._id.toString();

    if (!q || q.trim().length < 2) {
        return res.status(400).json({
            status: 'error',
            message: 'Arama sorgusu en az 2 karakter olmalıdır'
        });
    }

    const options = {
        page: parseInt(page),
        limit: parseInt(limit)
    };

    const results = await searchService.searchUsers(q.trim(), currentUserId, options);

    res.json({
        status: 'success',
        message: `"${q}" için ${results.total} kullanıcı bulundu`,
        data: results
    });
}));

/**
 * @swagger
 * /api/search/conversations:
 *   get:
 *     summary: Konuşma Arama
 *     description: Konuşmalar arasında arama yapar
 *     tags: [Search]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: q
 *         required: true
 *         description: Arama sorgusu
 *         schema:
 *           type: string
 *
 *       - in: query
 *         name: page
 *         description: Sayfa numarası
 *         schema:
 *           type: integer
 *           default: 1
 *       - in: query
 *         name: limit
 *         description: Sayfa başına sonuç sayısı
 *         schema:
 *           type: integer
 *           default: 20
 *     responses:
 *       200:
 *         description: Konuşma arama sonuçları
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
 *                             type: object
 *                             properties:
 *                               conversationId:
 *                                 type: string
 *                               participants:
 *                                 type: array
 *                                 items:
 *                                   type: object
 *                               lastMessageContent:
 *                                 type: string
 *                               highlights:
 *                                 type: object
 *                         total:
 *                           type: integer
 *                         page:
 *                           type: integer
 *                         totalPages:
 *                           type: integer
 *       400:
 *         description: Geçersiz arama sorgusu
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
 */
router.get('/conversations', authMiddleware, asyncHandler(async (req, res) => {
    const { q, page = 1, limit = 20 } = req.query;
    const userId = req.user._id.toString();

    if (!q || q.trim().length < 2) {
        return res.status(400).json({
            status: 'error',
            message: 'Arama sorgusu en az 2 karakter olmalıdır'
        });
    }

    const options = {
        page: parseInt(page),
        limit: parseInt(limit)
    };

    const results = await searchService.searchConversations(q.trim(), userId, options);

    res.json({
        status: 'success',
        message: `"${q}" için ${results.total} konuşma bulundu`,
        data: results
    });
}));

/**
 * @swagger
 * /api/search/stats:
 *   get:
 *     summary: Arama İstatistikleri
 *     description: Elasticsearch indeks istatistiklerini getirir
 *     tags: [Search]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: İstatistikler başarıyla getirildi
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
 *                         elasticsearch:
 *                           type: object
 *                           properties:
 *                             connected:
 *                               type: boolean
 *                             indices:
 *                               type: object
 *                               properties:
 *                                 messages:
 *                                   type: integer
 *                                 conversations:
 *                                   type: integer
 *                                 users:
 *                                   type: integer
 *       401:
 *         description: Yetkisiz erişim
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 */
router.get('/stats', authMiddleware, asyncHandler(async (req, res) => {
    const stats = await searchService.getSearchStats();

    res.json({
        status: 'success',
        data: stats
    });
}));

/**
 * @swagger
 * /api/search/migrate:
 *   post:
 *     summary: Migrate existing data to Elasticsearch (Development only)
 *     tags: [Search]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Migration completed successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 status:
 *                   type: string
 *
 *                 message:
 *                   type: string
 *
 *                 data:
 *                   type: object
 *                   properties:
 *                     users:
 *                       type: object
 *                     conversations:
 *                       type: object
 *                     messages:
 *                       type: object
 *       500:
 *         description: Migration failed
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 */
router.post('/migrate', authMiddleware, asyncHandler(async (req, res) => {
    if (process.env.NODE_ENV === 'production') {
        return res.status(403).json({
            status: 'error',
            message: 'Migration endpoint is not available in production'
        });
    }

    const results = await migrationService.migrateAll();

    res.json({
        status: 'success',
        message: 'Migration completed successfully',
        data: results
    });
}));

/**
 * @swagger
 * /api/search/index-counts:
 *   get:
 *     summary: Get Elasticsearch index counts
 *     tags: [Search]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Index counts retrieved successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 status:
 *                   type: string
 *
 *                 data:
 *                   type: object
 *                   properties:
 *                     messages:
 *                       type: number
 *                     conversations:
 *                       type: number
 *                     users:
 *                       type: number
 */
router.get('/index-counts', authMiddleware, asyncHandler(async (req, res) => {
    const counts = await migrationService.checkIndexCounts();

    res.json({
        status: 'success',
        data: counts
    });
}));

module.exports = router;