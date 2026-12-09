import admin from 'firebase-admin';

// Initialisation de Firebase Admin (une seule fois)
if (!admin.apps.length) {
  const serviceAccount = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT);
  admin.initializeApp({
    credential: admin.credential.cert(serviceAccount),
    databaseURL: "https://mdl-et-cvl-2027-default-rtdb.europe-west1.firebasedatabase.app/"
  });
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Méthode non autorisée' });

  const { action, orderRef } = req.body;
  const db = admin.database();

  try {
    // --- CRÉATION D'UNE COMMANDE (appelé par success.html) ---
    if (action === 'create') {
      if (!orderRef) return res.status(400).json({ error: 'orderRef requis' });
      
      const orderPath = db.ref(`buvette/commandes/${orderRef}`);
      const snapshot = await orderPath.once('value');
      
      if (snapshot.exists()) {
        return res.status(200).json({ success: true, message: 'Commande déjà existante' });
      }

      await orderPath.set({ timestamp: Date.now() });
      return res.status(200).json({ success: true, message: 'Commande enregistrée' });
    }

    // --- VÉRIFICATION ET SUPPRESSION (appelé par pick-up.html) ---
    if (action === 'validate-and-remove') {
      if (!orderRef) return res.status(400).json({ error: 'orderRef requis' });

      const orderPath = db.ref(`buvette/commandes/${orderRef}`);
      const snapshot = await orderPath.once('value');

      if (!snapshot.exists()) {
        return res.status(404).json({ error: 'Commande introuvable ou déjà retirée' });
      }

      const data = snapshot.val();
      const orderDate = new Date(data.timestamp);
      const today = new Date();

      const isSameDay = orderDate.getFullYear() === today.getFullYear() &&
                        orderDate.getMonth() === today.getMonth() &&
                        orderDate.getDate() === today.getDate();

      if (!isSameDay) {
        await orderPath.remove();
        return res.status(400).json({ error: 'Commande expirée (pas du jour). Elle a été annulée.' });
      }

      await orderPath.remove();
      return res.status(200).json({ success: true, message: 'Commande validée et retirée' });
    }

    return res.status(400).json({ error: 'Action inconnue' });
  } catch (error) {
    console.error("Erreur API orders:", error);
    return res.status(500).json({ error: 'Erreur interne', details: error.message });
  }
}
