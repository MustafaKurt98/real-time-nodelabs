const AppError = require('../utils/AppError');

const validateRegister = (req, res, next) => {
    if (!req.body || typeof req.body !== 'object') {
        return next(new AppError('Geçersiz JSON formatı veya boş body', 400));
    }

    const { username, email, password } = req.body;

    if (!username || !email || !password) {
        return next(new AppError('Kullanıcı adı, e-posta ve şifre gerekli', 400));
    }

    if (username.length < 3) {
        return next(new AppError('Kullanıcı adı en az 3 karakter olmalı', 400));
    }

    if (password.length < 6) {
        return next(new AppError('Şifre en az 6 karakter olmalı', 400));
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
        return next(new AppError('Geçerli bir e-posta adresi girin', 400));
    }

    next();
};

const validateLogin = (req, res, next) => {
    if (!req.body || typeof req.body !== 'object') {
        return next(new AppError('Geçersiz JSON formatı veya boş body', 400));
    }

    const { email, password } = req.body;

    if (!email || !password) {
        return next(new AppError('E-posta ve şifre gerekli', 400));
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
        return next(new AppError('Geçerli bir e-posta adresi girin', 400));
    }

    next();
};

const validateRefreshToken = (req, res, next) => {
    if (!req.body || typeof req.body !== 'object') {
        return next(new AppError('Geçersiz JSON formatı veya boş body', 400));
    }

    const { refreshToken } = req.body;

    if (!refreshToken) {
        return next(new AppError('Refresh token gerekli', 400));
    }

    next();
};

const validateSendMessage = (req, res, next) => {
    if (!req.body || typeof req.body !== 'object') {
        return next(new AppError('Geçersiz JSON formatı veya boş body', 400));
    }

    const { recipientId, content } = req.body;

    if (!recipientId || !content) {
        return next(new AppError('Alıcı ID ve mesaj içeriği gerekli', 400));
    }

    if (typeof content !== 'string' || content.trim().length === 0) {
        return next(new AppError('Mesaj içeriği geçerli bir metin olmalı', 400));
    }

    if (content.trim().length > 1000) {
        return next(new AppError('Mesaj içeriği 1000 karakterden fazla olamaz', 400));
    }

    next();
};

const validateConversationId = (req, res, next) => {
    const { conversationId } = req.params;

    if (!conversationId) {
        return next(new AppError('Konuşma ID gerekli', 400));
    }

    if (!conversationId.match(/^[0-9a-fA-F]{24}$/)) {
        return next(new AppError('Geçersiz konuşma ID formatı', 400));
    }

    next();
};

const validateMessageId = (req, res, next) => {
    const { messageId } = req.params;

    if (!messageId) {
        return next(new AppError('Mesaj ID gerekli', 400));
    }

    if (!messageId.match(/^[0-9a-fA-F]{24}$/)) {
        return next(new AppError('Geçersiz mesaj ID formatı', 400));
    }

    next();
};

module.exports = {
    validateRegister,
    validateLogin,
    validateRefreshToken,
    validateSendMessage,
    validateConversationId,
    validateMessageId
};
