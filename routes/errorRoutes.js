const express = require('express');
const router = express.Router();
const errorTracker = require('../utils/errorTracker');
const authMiddleware = require('../middleware/authMiddleware');

const asyncHandler = (fn) => (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
};

/**
 * @swagger
 * /api/errors/stats:
 *   get:
 *     summary: Hata İstatistikleri
 *     description: Sistem hata istatistiklerini getirir
 *     tags: [Error Monitoring]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Hata istatistikleri başarıyla getirildi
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
 *                         totalErrors:
 *                           type: integer
 *                         errorsByCategory:
 *                           type: object
 *                         errorsBySeverity:
 *                           type: object
 *                         topErrors:
 *                           type: array
 *                           items:
 *                             type: object
 *       401:
 *         description: Yetkisiz erişim
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 */
router.get('/stats', authMiddleware, asyncHandler(async (req, res) => {
    const stats = errorTracker.getErrorStats();

    res.json({
        status: 'success',
        message: 'Hata istatistikleri getirildi',
        data: stats
    });
}));

/**
 * @swagger
 * /api/errors/recent:
 *   get:
 *     summary: Son Hatalar
 *     description: En son oluşan hataları listeler
 *     tags: [Error Monitoring]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: limit
 *         description: Gösterilecek hata sayısı
 *         schema:
 *           type: integer
 *           default: 20
 *           maximum: 100
 *     responses:
 *       200:
 *         description: Son hatalar başarıyla getirildi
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
 *                         errors:
 *                           type: array
 *                           items:
 *                             type: object
 *                             properties:
 *                               id:
 *                                 type: string
 *                               timestamp:
 *                                 type: string
 *                                 format: date-time
 *                               message:
 *                                 type: string
 *                               category:
 *                                 type: string
 *                               severity:
 *                                 type: string
 *                               route:
 *                                 type: string
 *                               userId:
 *                                 type: string
 *       401:
 *         description: Yetkisiz erişim
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 */
router.get('/recent', authMiddleware, asyncHandler(async (req, res) => {
    const limit = Math.min(parseInt(req.query.limit) || 20, 100);
    const errors = errorTracker.getRecentErrors(limit);

    res.json({
        status: 'success',
        message: `Son ${errors.length} hata getirildi`,
        data: { errors }
    });
}));

/**
 * @swagger
 * /api/errors/search:
 *   get:
 *     summary: Hata Arama
 *     description: Hatalar arasında arama yapar
 *     tags: [Error Monitoring]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: q
 *         description: Arama sorgusu
 *         schema:
 *           type: string
 *       - in: query
 *         name: category
 *         description: Hata kategorisi filtresi
 *         schema:
 *           type: string
 *           enum: [VALIDATION, DATABASE, AUTHENTICATION, CLIENT_ERROR, SERVER_ERROR, NETWORK, EXTERNAL_SERVICE, UNKNOWN]
 *       - in: query
 *         name: severity
 *         description: Hata şiddeti filtresi
 *         schema:
 *           type: string
 *           enum: [low, medium, high]
 *       - in: query
 *         name: startDate
 *         description: Başlangıç tarihi (ISO format)
 *         schema:
 *           type: string
 *           format: date-time
 *       - in: query
 *         name: endDate
 *         description: Bitiş tarihi (ISO format)
 *         schema:
 *           type: string
 *           format: date-time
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
 *                         errors:
 *                           type: array
 *                           items:
 *                             type: object
 *                         total:
 *                           type: integer
 *       401:
 *         description: Yetkisiz erişim
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 */
router.get('/search', authMiddleware, asyncHandler(async (req, res) => {
    const { q, category, severity, startDate, endDate } = req.query;

    const filters = {};
    if (category) filters.category = category;
    if (severity) filters.severity = severity;
    if (startDate) filters.startDate = startDate;
    if (endDate) filters.endDate = endDate;

    const errors = errorTracker.searchErrors(q, filters);

    res.json({
        status: 'success',
        message: `${errors.length} hata bulundu`,
        data: {
            errors,
            total: errors.length,
            filters: filters,
            query: q || null
        }
    });
}));

/**
 * @swagger
 * /api/errors/health:
 *   get:
 *     summary: Sistem Sağlık Durumu
 *     description: Sistemin hata bazlı sağlık durumunu kontrol eder
 *     tags: [Error Monitoring]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Sağlık durumu başarıyla getirildi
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
 *                         status:
 *                           type: string
 *                           enum: [healthy, warning, critical]
 *                         errorsLastHour:
 *                           type: integer
 *                         highSeverityErrors:
 *                           type: integer
 *                         mediumSeverityErrors:
 *                           type: integer
 *                         healthCheckTime:
 *                           type: string
 *                           format: date-time
 *       401:
 *         description: Yetkisiz erişim
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 */
router.get('/health', authMiddleware, asyncHandler(async (req, res) => {
    const healthStatus = errorTracker.getHealthStatus();

    res.json({
        status: 'success',
        message: `Sistem durumu: ${healthStatus.status}`,
        data: healthStatus
    });
}));

/**
 * @swagger
 * /api/errors/clear:
 *   delete:
 *     summary: Hata Geçmişini Temizle
 *     description: Tüm hata geçmişini ve istatistikleri temizler
 *     tags: [Error Monitoring]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Hata geçmişi başarıyla temizlendi
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/SuccessResponse'
 *       401:
 *         description: Yetkisiz erişim
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 */
router.delete('/clear', authMiddleware, asyncHandler(async (req, res) => {
    errorTracker.clearErrorHistory();

    res.json({
        status: 'success',
        message: 'Tüm hata geçmişi temizlendi'
    });
}));



module.exports = router;