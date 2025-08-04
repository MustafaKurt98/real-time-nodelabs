const express = require('express');
const app = express();
const errorMiddleware = require('./middleware/errorMiddleware');
const logger = require('./utils/logger');
const { serve, setup } = require('./config/swagger');

app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));
app.use(express.static('public'));

app.use((req, res, next) => {
    const startTime = Date.now();

    const originalEnd = res.end;

    res.end = function (...args) {
        const duration = Date.now() - startTime;
        const userId = req.user?._id || 'anonymous';

        logger.logAPI(req.method, req.path, userId, res.statusCode, {
            duration: `${duration}ms`,
            userAgent: req.get('User-Agent'),
            ip: req.ip,
            bodySize: req.get('Content-Length') || 0
        });

        originalEnd.apply(this, args);
    };

    next();
});



const authRoutes = require('./routes/authRoutes');
const userRoutes = require('./routes/userRoutes');
const messageRoutes = require('./routes/messageRoutes');
const searchRoutes = require('./routes/searchRoutes');
const errorRoutes = require('./routes/errorRoutes');

app.use('/docs', serve, setup);

app.use('/api/auth', authRoutes);
app.use('/api/user', userRoutes);
app.use('/api/messages', messageRoutes);
app.use('/api/search', searchRoutes);
app.use('/api/errors', errorRoutes);

/**
 * @swagger
 * /:
 *   get:
 *     summary: API Durum Kontrolü
 *     description: API'nin çalışıp çalışmadığını kontrol eder
 *     tags: [System Tests]
 *     responses:
 *       200:
 *         description: API başarıyla çalışıyor
 *         content:
 *           text/plain:
 *             schema:
 *               type: string
 *
 */
app.get('/', (req, res) => {
    res.sendFile('index.html', { root: 'public' });
});





app.use(errorMiddleware);

module.exports = app;