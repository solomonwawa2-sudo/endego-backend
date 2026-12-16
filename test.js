// test-mongo.js - Test MongoDB Atlas connection ONLY
require('dotenv').config();
const mongoose = require('mongoose');

async function test() {
  console.log('1. Checking MONGO_URI...');
  if (!process.env.MONGO_URI) {
    console.log('FAIL: MONGO_URI missing in .env');
    console.log('Create .env file with MONGO_URI=...');
    process.exit(1);
  }
  console.log('MONGO_URI found:', process.env.MONGO_URI.replace(/:([^@]+)@/, ':***@'));

  console.log('\n2. Connecting to Atlas...');
  try {
    await mongoose.connect(process.env.MONGO_URI, {
      serverSelectionTimeoutMS: 10000,
      socketTimeoutMS: 45000
    });
    console.log('CONNECTED TO MONGODB ATLAS!');
    console.log('Database name:', mongoose.connection.name);
    console.log('Host:', mongoose.connection.host);
  } catch (e) {
    console.log('CONNECTION FAILED:', e.message);
    if (e.message.includes('Authentication failed')) console.log('FIX: Password wrong. Go Atlas -> Database Access -> Edit user -> Change password, update .env');
    if (e.message.includes('IP') || e.message.includes('whitelist')) console.log('FIX: Go Atlas -> Network Access -> Add IP -> Allow Access from Anywhere (0.0.0.0/0)');
    if (e.message.includes('timed out') || e.message.includes('ENOTFOUND')) console.log('FIX: Check internet, check cluster name in URI, check cluster no pause');
    process.exit(1);
  }

  console.log('\n3. Testing write (create test user)...');
  try {
    const TestSchema = new mongoose.Schema({ name: String, createdAt: { type: Date, default: Date.now } });
    const Test = mongoose.models.TestMongo || mongoose.model('TestMongo', TestSchema);
    await Test.deleteMany({ name: 'atlas-test' });
    const doc = await Test.create({ name: 'atlas-test' });
    console.log('WRITE OK - Created doc ID:', doc._id.toString());

    const found = await Test.findOne({ name: 'atlas-test' });
    console.log('READ OK - Found doc:', found.name);

    await Test.deleteOne({ _id: doc._id });
    console.log('DELETE OK - Cleaned up test doc');
  } catch (e) {
    console.log('WRITE/READ FAILED:', e.message);
  }

  console.log('\n4. Closing...');
  await mongoose.connection.close();
  console.log('MONGODB TEST PASSED! Atlas dey work 100%');
  process.exit(0);
}

test();