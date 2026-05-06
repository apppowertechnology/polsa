const admin = require('firebase-admin');
const serviceAccount = require("./serviceAccountKey.json");

// Initialize Firebase Admin using the project ID from your service account
admin.initializeApp({
  credential: admin.credential.cert(serviceAccount),
  databaseURL: `https://${serviceAccount.project_id}-default-rtdb.firebaseio.com`
});

const db = admin.database();

async function generateMissingDisplayIds() {
  console.log("🔍 Checking for contestants with missing display IDs...");
  
  try {
    const contestantsRef = db.ref('contestants');
    const snapshot = await contestantsRef.once('value');
    const contestants = snapshot.val();

    if (!contestants) {
      console.log("ℹ️ No contestants found in the database.");
      process.exit(0);
    }

    const updates = {};
    let missingCount = 0;
    const year = new Date().getFullYear();
    let baseSequence = Date.now(); // Start with current timestamp for sequence generation

    Object.keys(contestants).forEach(key => {
      const contestant = contestants[key];
      
      if (!contestant.displayId) {
        missingCount++;
        // Increment baseSequence to ensure unique sequence for each generated ID
        baseSequence++; 
        const sequence = baseSequence.toString().slice(-3);
        const newDisplayId = `POLSA-AWARD${year}/${sequence}`;

        console.log(`[MISSING] Contestant: ${contestant.name || 'Unknown'} (Key: ${key}) - Generating new displayId: ${newDisplayId}`);
        updates[`${key}/displayId`] = newDisplayId;
      }
    });

    if (missingCount > 0) {
      console.log(`Attempting to update ${missingCount} contestant records...`);
      await contestantsRef.update(updates);
      console.log(`✅ Successfully generated and updated display IDs for ${missingCount} contestant records.`);
    } else {
      console.log("✅ All contestants already have a display ID.");
    }
  } catch (error) {
    console.error("❌ Error during display ID generation:", error);
  } finally {
    process.exit(0);
  }
}

generateMissingDisplayIds();