import admin from 'firebase-admin';
import fs from 'fs';
import path from 'path';

if (!admin.apps.length) {
  const serviceAccount = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT);
  admin.initializeApp({
    credential: admin.credential.cert(serviceAccount),
    databaseURL: "https://mdl-et-cvl-2027-default-rtdb.europe-west1.firebasedatabase.app/"
  });
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') return res.status(200).end();

  const db = admin.database();
  const stocksRef = db.ref('buvette/stocks');

  // --- GET : Récupérer tous les stocks ---
  if (req.method === 'GET') {
    try {
      const snapshot = await stocksRef.once('value');
      const stocks = snapshot.val() || {};
      return res.status(200).json({ stocks });
    } catch (error) {
      return res.status(500).json({ error: 'Erreur lecture stocks', details: error.message });
    }
  }

  // --- POST : Actions ---
  if (req.method === 'POST') {
    const { action, productId, newStock, items } = req.body;

    try {
      // Action : Mettre à jour un stock spécifique
      if (action === 'update-stock') {
        if (productId === undefined || newStock === undefined) {
          return res.status(400).json({ error: 'productId et newStock requis' });
        }
        await stocksRef.child(String(productId)).set(Number(newStock));
        return res.status(200).json({ success: true, message: 'Stock mis à jour' });
      }

      // Action : Décrémenter les stocks après une commande
      if (action === 'decrement-stocks') {
        if (!items || !Array.isArray(items)) {
          return res.status(400).json({ error: 'items requis (tableau)' });
        }

        const updates = {};
        const snapshot = await stocksRef.once('value');
        const currentStocks = snapshot.val() || {};

        for (const item of items) {
          const id = String(item.id);
          const qty = Number(item.qty);
          const current = currentStocks[id] || 0;
          updates[id] = Math.max(0, current - qty);
        }

        await stocksRef.update(updates);
        return res.status(200).json({ success: true, message: 'Stocks décrémentés' });
      }

      return res.status(400).json({ error: 'Action inconnue' });
    } catch (error) {
      return res.status(500).json({ error: 'Erreur traitement', details: error.message });
    }
  }

  return res.status(405).json({ error: 'Méthode non autorisée' });
}
