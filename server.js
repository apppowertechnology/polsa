const express = require('express');
const admin = require('firebase-admin');
const cors = require('cors');
const axios = require('axios');
require('dotenv').config();

const app = express();
app.use(cors());
app.use(express.json());

// Initialize Firebase Admin (Replace with your service account key path)
const serviceAccount = require("./serviceAccountKey.json");
admin.initializeApp({
  credential: admin.credential.cert(serviceAccount),
  databaseURL: "https://imssbn-9d69a-default-rtdb.firebaseio.com"
});

const db = admin.database();
const PAYSTACK_SECRET_KEY = process.env.PAYSTACK_SECRET_KEY; 

app.post('/verify-payment', async (req, res) => {
  try {
    const { reference, contestantId, votes, amount, email, name } = req.body;

    console.log(`[1/5] Request received for Reference: ${reference}`);

    // 1. VALIDATE INPUT
    if (!reference || !contestantId || !votes || !amount) {
      return res.status(400).json({ success: false, message: "Missing required fields" });
    }

    // 2. CHECK CONTESTANT FIRST
    const contestantRef = db.ref(`contestants/${contestantId}`);
    const snapshot = await contestantRef.once("value");

    if (!snapshot.exists()) {
      console.error(`[ERROR] Contestant ${contestantId} not found`);
      return res.status(404).json({ success: false, message: "Contestant not found" });
    }

    // 3. VERIFY PAYMENT WITH PAYSTACK
    const paystackResponse = await axios.get(
      `https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`,
      { headers: { Authorization: `Bearer ${PAYSTACK_SECRET_KEY}` } }
    );

    const tx = paystackResponse.data?.data;
    if (!tx || tx.status !== "success") {
      return res.status(400).json({ success: false, message: "Payment verification failed" });
    }

    // Verify amount (Paystack uses kobo, backend receives Naira)
    const expectedAmountKobo = Number(amount) * 100;
    if (tx.amount < expectedAmountKobo) {
      return res.status(400).json({ success: false, message: "Amount mismatch" });
    }

    // 4. UPDATE VOTES SAFELY (Atomic Transaction)
    await contestantRef.transaction((currentData) => {
      if (currentData) {
        currentData.votes = (Number(currentData.votes) || 0) + Number(votes);
      }
      return currentData;
    });
    console.log(`[4/5] Votes updated for ${name}`);

    // 5. SAVE TRANSACTION (CRITICAL FOR ADMIN VISIBILITY)
    const transactionData = {
      reference,
      contestantId,
      contestantName: name,
      email,
      votes: Number(votes),
      amount: Number(amount),
      status: "success",
      mode: PAYSTACK_SECRET_KEY.includes("test") ? "TEST" : "LIVE",
      createdAt: admin.database.ServerValue.TIMESTAMP
    };

    await db.ref("transactions").push(transactionData);
    console.log(`[5/5] Transaction record saved for Reference: ${reference}`);

    return res.json({ success: true, message: "Vote cast successfully!" });

  } catch (error) {
    console.error("CRITICAL ERROR:", error.response?.data || error.message);
    return res.status(500).json({ success: false, message: "Internal server error" });
  }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Backend running on port ${PORT}`));