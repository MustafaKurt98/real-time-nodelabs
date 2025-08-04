const { verifyToken } = require('../utils/jwt');
const User = require('../models/User');
const AppError = require('../utils/AppError');

const authMiddleware = async (req, res, next) => {
    try {
        const authHeader = req.headers.authorization;

        if (!authHeader || !authHeader.startsWith('Bearer ')) {
            return next(new AppError('Token bulunamadı. Lütfen giriş yapın.', 401));
        }

        const token = authHeader.substring(7);

        const decoded = verifyToken(token);

        const user = await User.findById(decoded.userId).select('-password');
        if (!user) {
            return next(new AppError('Bu token ile ilişkili kullanıcı bulunamadı.', 401));
        }

        req.user = user;
        next();
    } catch (error) {
        return next(new AppError('Geçersiz token. Lütfen tekrar giriş yapın.', 401));
    }
};

module.exports = authMiddleware;
