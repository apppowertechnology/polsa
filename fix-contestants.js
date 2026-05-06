const admin = require('firebase-admin');
const serviceAccount = require("./serviceAccountKey.json");

// Initialize Firebase Admin using the project ID from your service account
admin.initializeApp({
  credential: admin.credential.cert(serviceAccount),
  databaseURL: `https://${serviceAccount.project_id}-default-rtdb.firebaseio.com`
});

const db = admin.database();

async function runIDRepair() {
  console.log("🔍 Fetching contestants for verification...");
  
  try {
    const contestantsRef = db.ref('contestants');
    const snapshot = await contestantsRef.once('value');
    const contestants = snapshot.val();

    if (!contestants) {
      console.log("ℹ️ No contestants found in the database.");
      process.exit(0);
    }

    const updates = {};
    let mismatchCount = 0;

    Object.keys(contestants).forEach(key => {
      const contestant = contestants[key];
      // Check if internal 'id' matches the database key
      if (contestant.id !== key) {
        console.log(`[MISMATCH] Found error in: ${contestant.name || 'Unknown'}. Key: ${key}, Internal ID: ${contestant.id}`);
        updates[`${key}/id`] = key;
        mismatchCount++;
      }
    });

    if (mismatchCount > 0) {
      await contestantsRef.update(updates);
      console.log(`✅ Successfully repaired ${mismatchCount} contestant records.`);
    } else {
      console.log("✅ All contestant IDs are already synchronized with database keys.");
    }
  } catch (error) {
    console.error("❌ Error during repair:", error);
  } finally {
    process.exit(0);
  }
}

runIDRepair();