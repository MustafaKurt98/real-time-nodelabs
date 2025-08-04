const express = require('express');
const router = express.Router();
const authService = require('../services/authService');
const authMiddleware = require('../middleware/authMiddleware');
const { validateRegister, validateLogin, validateRefreshToken } = require('../middleware/validateMiddleware');

const asyncHandler = (fn) => (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
};

/**
 * @swagger
 * /api/auth/register:
 *   post:
 *     summary: Kullanıcı Kaydı
 *     description: Yeni kullanıcı oluşturur ve JWT token döner
 *     tags: [Authentication]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/RegisterRequest'
 *     responses:
 *       201:
 *         description: Kullanıcı başarıyla oluşturuldu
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
 *                         user:
 *                           $ref: '#/components/schemas/User'
 *                         accessToken:
 *                           type: string
 *                           description: JWT Access Token
 *                         refreshToken:
 *                           type: string
 *                           description: JWT Refresh Token
 *       400:
 *         description: Geçersiz veri
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       409:
 *         description: Kullanıcı zaten mevcut
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 */
router.post('/register', validateRegister, asyncHandler(async (req, res) => {
    const result = await authService.register(req.body);
    res.status(201).json({
        status: 'success',
        message: 'Kullanıcı başarıyla kayıt edildi',
        data: result
    });
}));

/**
 * @swagger
 * /api/auth/login:
 *   post:
 *     summary: Kullanıcı Girişi
 *     description: Mevcut kullanıcı giriş yapar ve JWT token alır
 *     tags: [Authentication]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/LoginRequest'
 *     responses:
 *       200:
 *         description: Giriş başarılı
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
 *                         user:
 *                           $ref: '#/components/schemas/User'
 *                         accessToken:
 *                           type: string
 *                           description: JWT Access Token
 *                         refreshToken:
 *                           type: string
 *                           description: JWT Refresh Token
 *       401:
 *         description: Geçersiz kimlik bilgileri
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 */
router.post('/login', validateLogin, asyncHandler(async (req, res) => {
    const { email, password } = req.body;
    const result = await authService.login(email, password);
    res.json({
        status: 'success',
        message: 'Giriş başarılı',
        data: result
    });
}));

/**
 * @swagger
 * /api/auth/refresh:
 *   post:
 *     summary: Token Yenileme
 *     description: Refresh token kullanarak yeni access token alır
 *     tags: [Authentication]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [refreshToken]
 *             properties:
 *               refreshToken:
 *                 type: string
 *                 description: Geçerli refresh token
 *     responses:
 *       200:
 *         description: Token başarıyla yenilendi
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
 *                         accessToken:
 *                           type: string
 *                           description: Yeni JWT Access Token
 *       401:
 *         description: Geçersiz refresh token
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 */
router.post('/refresh', validateRefreshToken, asyncHandler(async (req, res) => {
    const { refreshToken } = req.body;
    const result = await authService.refreshAccessToken(refreshToken);
    res.json({
        status: 'success',
        message: 'Token yenilendi',
        data: result
    });
}));

/**
 * @swagger
 * /api/auth/logout:
 *   post:
 *     summary: Çıkış Yap
 *     description: Kullanıcı oturumunu sonlandırır
 *     tags: [Authentication]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Başarıyla çıkış yapıldı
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
router.post('/logout', authMiddleware, asyncHandler(async (req, res) => {
    const result = await authService.logout(req.user._id);
    res.json({
        status: 'success',
        message: 'Başarıyla çıkış yapıldı',
        data: result
    });
}));

/**
 * @swagger
 * /api/auth/me:
 *   get:
 *     summary: Profil Bilgisi
 *     description: Giriş yapmış kullanıcının profil bilgilerini getirir
 *     tags: [Authentication]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Profil bilgisi başarıyla getirildi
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
 *                         user:
 *                           $ref: '#/components/schemas/User'
 *       401:
 *         description: Yetkisiz erişim
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 */
router.get('/me', authMiddleware, asyncHandler(async (req, res) => {
    const result = await authService.getProfile(req.user._id);
    res.json({
        status: 'success',
        message: 'Profil bilgisi getirildi',
        data: result
    });
}));

module.exports = router;