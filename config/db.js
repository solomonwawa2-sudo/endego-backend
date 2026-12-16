const mongoose = require('mongoose');
const connectDB = async (retries = 3) => {
  if (!process.env.MONGO_URI) { console.error('MONGO_URI is missing in .env'); process.exit(1); }
  for (let attempt = 1; attempt <= retries; attempt++) {
    try { await mongoose.connect(process.env.MONGO_URI, { serverSelectionTimeoutMS: 10000, socketTimeoutMS: 45000, maxPoolSize: 10 }); console.log('MongoDB Connected'); break; }
    catch (err) { console.error(`MongoDB Failed (attempt ${attempt}/${retries}):`, err.message); if (attempt === retries) { console.error('All MongoDB retries failed'); process.exit(1); } await new Promise(r => setTimeout(r, 3000)); }
  }
  mongoose.connection.on('disconnected', () => console.log('MongoDB disconnected'));
  mongoose.connection.on('error', (err) => console.error('MongoDB connection error:', err.message));
};
module.exports = connectDB;
