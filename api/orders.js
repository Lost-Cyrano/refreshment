import admin from 'firebase-admin';

// ============================================================
// INITIALISATION FIREBASE ADMIN (robuste)
// ============================================================
if (!admin.apps.length) {
  try {
    const serviceAccountRaw = process.env.FIREBASE_SERVICE_ACCOUNT;
    
    if (!serviceAccountRaw) {
      throw new Error('La variable FIREBASE_SERVICE_ACCOUNT est manquante sur Vercel.');
    }

    let serviceAccount;
    try {
      serviceAccount = JSON.parse(serviceAccountRaw);
    } catch (parseErr) {
      throw new Error('FIREBASE_SERVICE_ACCOUNT n\'est pas un JSON valide. Vérifiez les retours à la ligne ou les caractères spéciaux.');
    }

    // Vérification des champs obligatoires
    if (!serviceAccount.project_id || !serviceAccount.private_key || !serviceAccount.client_email) {
      throw new Error('FIREBASE_SERVICE_ACCOUNT est incomplet (project_id, private_key ou client_email manquant).');
    }

    // Correction des retours à la ligne dans la clé privée si nécessaire
    if (serviceAccount.private_key && serviceAccount.private_key.includes('\\n')) {
      serviceAccount.private_key = serviceAccount.private_key.replace(/\\n/g, '\n');
    }

    admin.initializeApp({
      credential: admin.credential.cert(serviceAccount),
      databaseURL: "https://mdl-et-cvl-2027-default-rtdb.europe-west1.firebasedatabase.app/"
    });
    
    console.log('Firebase Admin initialisé avec succès.');
  } catch (initErr) {
    console.error('ERREUR CRITIQUE INITIALISATION FIREBASE ADMIN :', initErr.message);
    // On ne throw pas ici pour laisser la fonction renvoyer une erreur JSON propre
  }
}

// ============================================================
// HANDLER PRINCIPAL
// ============================================================
export default async function handler(req, res) {
  // Gestion CORS
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Méthode non autorisée' });

  // Vérification que Firebase Admin est bien initialisé
  if (!admin.apps.length) {
    return res.status(500).json({ 
      error: 'Firebase Admin non initialisé', 
      details: 'Vérifiez la variable FIREBASE_SERVICE_ACCOUNT sur Vercel.'
    });
  }

  const { action, orderRef, orderItems, firebaseLink, stock } = req.body;
  const db = admin.database();

  try {
    // ============================================================
    // 1. CRÉATION D'UNE COMMANDE + DÉCRÉMENTATION DES STOCKS
    // ============================================================
    if (action === 'create') {
      if (!orderRef) return res.status(400).json({ error: 'orderRef requis' });
      if (!orderItems || !Array.isArray(orderItems)) return res.status(400).json({ error: 'orderItems requis' });

      const orderPath = db.ref(`buvette/commandes/${orderRef}`);
      const snapshot = await orderPath.once('value');
      
      if (snapshot.exists()) {
        return res.status(200).json({ success: true, message: 'Commande déjà existante' });
      }

      // Décrémentation des stocks
      for (const item of orderItems) {
        const stockPath = db.ref(`buvette/stocks/${item.firebaseLink}`);
        const stockSnap = await stockPath.once('value');
        const currentStock = stockSnap.val() || 0;
        const newStock = Math.max(0, currentStock - item.qty);
        await stockPath.set(newStock);
      }

      await orderPath.set({ timestamp: Date.now() });
      return res.status(200).json({ success: true, message: 'Commande enregistrée et stocks mis à jour' });
    }

    // ============================================================
    // 2. VÉRIFICATION ET SUPPRESSION (pick-up)
    // ============================================================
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

    // ============================================================
    // 3. RÉCUPÉRATION DES STOCKS (GET)
    // ============================================================
    if (action === 'get-stocks') {
      const stocksRef = db.ref('buvette/stocks');
      const snapshot = await stocksRef.once('value');
      const stocks = snapshot.val() || {};
      return res.status(200).json({ success: true, stocks });
    }

    // ============================================================
    // 4. MISE À JOUR D'UN STOCK (admin)
    // ============================================================
    if (action === 'update-stock') {
      if (!firebaseLink) return res.status(400).json({ error: 'firebaseLink requis' });
      if (typeof stock !== 'number' || stock < 0) return res.status(400).json({ error: 'stock invalide' });

      const stockPath = db.ref(`buvette/stocks/${firebaseLink}`);
      await stockPath.set(stock);
      return res.status(200).json({ success: true, message: 'Stock mis à jour' });
    }

    return res.status(400).json({ error: 'Action inconnue' });
  } catch (error) {
    console.error("Erreur API orders:", error);
    return res.status(500).json({ 
      error: 'Erreur interne', 
      details: error.message,
      code: error.code || 'UNKNOWN'
    });
  }
}
