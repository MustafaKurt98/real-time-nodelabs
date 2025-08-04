const User = require('../models/User');

class UserService {
    async getAllUsers() {
        const users = await User.find({}, {
            password: 0
        }).sort({ createdAt: -1 });

        return users;
    }
}

module.exports = new UserService();
