const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const dotenv = require('dotenv');
const bcrypt = require('bcrypt');

dotenv.config();

const app = express();
const PORT = process.env.PORT || 5000;
const MONGO_URI = process.env.MONGO_URI;

// Check required environment variables
if (!MONGO_URI) {
  console.error("Error: MONGO_URI is not defined in .env");
  process.exit(1);
}

// Middleware
app.use(cors());
app.use(express.json());

// -------------------- MONGOOSE CONNECTION --------------------
mongoose.connect(MONGO_URI, { useNewUrlParser: true, useUnifiedTopology: true })
  .then(() => console.log('MongoDB connected'))
  .catch(err => console.error('MongoDB connection error:', err));

// -------------------- USER MODEL --------------------
const userSchema = new mongoose.Schema({
  name: { type: String, required: true },
  email: { type: String, required: true, unique: true },
  password: { type: String, required: true },
  phoneNumber: { type: String, required: true },
  address: { type: String },
  farmName: { type: String },
  farmId: { type: Number, unique: true }
}, { timestamps: true });

const User = mongoose.model('User', userSchema);

// -------------------- API KEY MODEL --------------------
const apiKeySchema = new mongoose.Schema({
  farmId: { type: Number, required: true, unique: true },
  apiKey: { type: String, required: true },
}, { timestamps: true });

const ApiKey = mongoose.model('ApiKey', apiKeySchema);

// -------------------- LED MODEL --------------------
const ledSchema = new mongoose.Schema({
  farmId: { type: Number, required: true, unique: true },
  ledStatus: { type: String, enum: ["on", "off"], required: true }
}, { timestamps: true });

const Led = mongoose.model("Led", ledSchema);

// -------------------- SIGNUP --------------------
app.post('/api/auth/signup', async (req, res) => {
  try {
    const { name, email, password, phoneNumber, address, farmName } = req.body;

    if (!name || !email || !password || !phoneNumber || !farmName) {
      return res.status(400).json({ message: "Missing required fields" });
    }

    const existingUser = await User.findOne({ email });
    if (existingUser) return res.status(400).json({ message: "User already exists" });

    const hashedPassword = await bcrypt.hash(password, 10);
    const lastUser = await User.findOne({}).sort({ farmId: -1 });
    const nextFarmId = lastUser?.farmId ? lastUser.farmId + 1 : 1;

    const newUser = new User({
      name,
      email,
      password: hashedPassword,
      phoneNumber,
      address,
      farmName,
      farmId: nextFarmId
    });
    await newUser.save();

    const apiKey = Math.random().toString(36).substring(2, 18).toUpperCase();
    const newApiKey = new ApiKey({ farmId: nextFarmId, apiKey });
    await newApiKey.save();

    res.status(201).json({
      message: "User created successfully",
      user: { id: newUser._id, name, email, phoneNumber, address, farmName, farmId: nextFarmId },
      apiKey
    });
  } catch (err) {
    console.error("Signup error:", err);
    res.status(500).json({ error: err.message });
  }
});

// -------------------- LOGIN --------------------
app.post('/api/auth/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    const user = await User.findOne({ email });
    if (!user) return res.status(400).json({ message: "Invalid email or password" });

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) return res.status(400).json({ message: "Invalid email or password" });

    const apiKeyRecord = await ApiKey.findOne({ farmId: user.farmId });

    res.status(200).json({
      message: "Login successful",
      user: { id: user._id, name: user.name, email, phoneNumber: user.phoneNumber, address: user.address, farmName: user.farmName, farmId: user.farmId },
      apiKey: apiKeyRecord?.apiKey
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// -------------------- SAVE API KEY --------------------
app.post('/api/saveKey', async (req, res) => {
  try {
    const { farmId, apiKey } = req.body;
    if (!farmId || !apiKey) return res.status(400).json({ message: 'farmId and apiKey are required' });

    const farmIdNumber = Number(farmId);
    if (isNaN(farmIdNumber)) return res.status(400).json({ message: 'farmId must be a valid number' });

    let record = await ApiKey.findOne({ farmId: farmIdNumber });
    if (record) {
      record.apiKey = apiKey;
      await record.save();
      return res.status(200).json({ message: 'API key updated successfully', record });
    }

    const newRecord = new ApiKey({ farmId: farmIdNumber, apiKey });
    await newRecord.save();
    res.status(201).json({ message: 'API key saved successfully', record: newRecord });
  } catch (err) {
    console.error("Error saving API key:", err);
    res.status(500).json({ error: err.message });
  }
});

// -------------------- LED CONTROL (CREATE/UPDATE PER FARM) --------------------
app.post('/api/led', async (req, res) => {
  try {
    const { state, farmId } = req.body;

    if (!farmId) return res.status(400).json({ message: "farmId is required" });
    if (!state || !["on", "off"].includes(state.toLowerCase())) {
      return res.status(400).json({ message: "state must be 'on' or 'off'" });
    }

    const farmIdNumber = Number(farmId);
    if (isNaN(farmIdNumber)) return res.status(400).json({ message: "farmId must be a valid number" });

    // Find existing LED record
    let led = await Led.findOne({ farmId: farmIdNumber });
    if (!led) {
      // Create if it doesn't exist
      led = new Led({ farmId: farmIdNumber, ledStatus: state.toLowerCase() });
    } else {
      // Update existing state
      led.ledStatus = state.toLowerCase();
    }
    await led.save();

    res.status(200).json({
      success: true,
      farmId: farmIdNumber,
      ledStatus: led.ledStatus,
      message: `LED for farm ${farmIdNumber} set to ${led.ledStatus}`
    });
  } catch (err) {
    console.error("Error controlling LED:", err);
    res.status(500).json({ error: err.message });
  }
});

// -------------------- GET LED STATUS BY FARM --------------------
app.get('/api/led/:farmId', async (req, res) => {
  try {
    const farmId = Number(req.params.farmId);
    if (isNaN(farmId)) return res.status(400).json({ message: "farmId must be a valid number" });

    const led = await Led.findOne({ farmId });
    if (!led) return res.status(404).json({ message: `No LED data found for farm ${farmId}` });

    res.status(200).json({
      success: true,
      farmId: led.farmId,
      ledStatus: led.ledStatus
    });
  } catch (err) {
    console.error("Error fetching LED data:", err);
    res.status(500).json({ error: err.message });
  }
});


// -------------------- START SERVER --------------------
app.listen(PORT, '0.0.0.0', () => 
  console.log(`Server running on http://0.0.0.0:${PORT}`)
);

