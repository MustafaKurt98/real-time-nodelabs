const User = require('../models/User');
const { generateToken, generateRefreshToken, verifyRefreshToken } = require('../utils/jwt');
const AppError = require('../utils/AppError');
const logger = require('../utils/logger');
const searchService = require('./searchService');

class AuthService {
    async register(userData) {
        const { username, email, password } = userData;

        logger.logAuth('REGISTER_ATTEMPT', null, { username, email });

        const existingUser = await User.findOne({
            $or: [{ email }, { username }]
        });

        if (existingUser) {
            if (existingUser.email === email) {
                logger.logAuth('REGISTER_FAILED', null, { reason: 'email_exists', email });
                throw new AppError('Bu e-posta adresi zaten kullanımda', 400);
            }
            if (existingUser.username === username) {
                logger.logAuth('REGISTER_FAILED', null, { reason: 'username_exists', username });
                throw new AppError('Bu kullanıcı adı zaten kullanımda', 400);
            }
        }

        const user = await User.create({
            username,
            email,
            password
        });

        logger.logDatabase('CREATE', 'User', { userId: user._id, username, email });

        try {
            await searchService.indexUser(user);
        } catch (error) {
            logger.logError('ELASTICSEARCH_INDEX_USER', error);
        }

        const accessToken = generateToken(user._id);
        const refreshToken = generateRefreshToken(user._id);

        const userResponse = {
            _id: user._id,
            username: user.username,
            email: user.email,
            createdAt: user.createdAt
        };

        logger.logAuth('REGISTER_SUCCESS', user._id, { username, email });

        return {
            user: userResponse,
            accessToken,
            refreshToken
        };
    }

    async login(email, password) {
        logger.logAuth('LOGIN_ATTEMPT', null, { email });

        const user = await User.findOne({ email }).select('+password');

        if (!user || !(await user.matchPassword(password))) {
            logger.logAuth('LOGIN_FAILED', null, { email, reason: 'invalid_credentials' });
            throw new AppError('Geçersiz e-posta veya şifre', 401);
        }

        const accessToken = generateToken(user._id);
        const refreshToken = generateRefreshToken(user._id);

        const userResponse = {
            _id: user._id,
            username: user.username,
            email: user.email,
            createdAt: user.createdAt
        };

        logger.logAuth('LOGIN_SUCCESS', user._id, { email, username: user.username });

        return {
            user: userResponse,
            accessToken,
            refreshToken
        };
    }

    async refreshAccessToken(refreshToken) {
        const decoded = verifyRefreshToken(refreshToken);

        const user = await User.findById(decoded.userId);
        if (!user) {
            throw new AppError('Kullanıcı bulunamadı', 404);
        }

        const newAccessToken = generateToken(user._id);

        return {
            accessToken: newAccessToken
        };
    }

    async getProfile(userId) {
        const user = await User.findById(userId);

        if (!user) {
            throw new AppError('Kullanıcı bulunamadı', 404);
        }

        return {
            _id: user._id,
            username: user.username,
            email: user.email,
            createdAt: user.createdAt,
            updatedAt: user.updatedAt
        };
    }

    async logout() {
        return {
            message: 'Başarıyla çıkış yapıldı'
        };
    }
}

module.exports = new AuthService();
