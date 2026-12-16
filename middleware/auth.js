const jwt = require('jsonwebtoken');
const User = require('../models/User');
module.exports = async (req, res, next) => {
  try {
    if (!process.env.JWT_SECRET) return res.status(500).json({ message: 'Server config error' });
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) return res.status(401).json({ message: 'No token, login first' });
    const token = authHeader.split(' ')[1]?.trim();
    if (!token) return res.status(401).json({ message: 'No token, login first' });
    let decoded; try { decoded = jwt.verify(token, process.env.JWT_SECRET); } catch (e) { if (e.name === 'TokenExpiredError') return res.status(401).json({ message: 'Token expired, login again' }); return res.status(401).json({ message: 'Invalid token' }); }
    const userId = decoded.id || decoded.userId || decoded._id;
    if (!userId) return res.status(401).json({ message: 'Invalid token, login again' });
    const user = await User.findById(userId).select('_id username accountStatus isBanned isAdmin isVerified').lean();
    if (!user) return res.status(401).json({ message: 'User not found, login again' });
    if (user.isBanned || user.accountStatus === 'banned' || user.accountStatus === 'suspended') return res.status(403).json({ message: 'Account suspended, contact support' });
    req.user = { id: user._id.toString(), username: user.username, isAdmin: !!user.isAdmin, isVerified: !!user.isVerified };
    next();
  } catch (e) { res.status(401).json({ message: 'Invalid token' }); }
};
