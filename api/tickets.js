import admin from 'firebase-admin';

if (!admin.apps.length) {
  try {
    const sa = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT);
    if (sa.private_key.includes('\\n')) sa.private_key = sa.private_key.replace(/\\n/g, '\n');
    admin.initializeApp({
      credential: admin.credential.cert(sa),
      databaseURL: "https://mdl-et-cvl-2027-default-rtdb.europe-west1.firebasedatabase.app/"
    });
  } catch (e) { console.error('Init Firebase:', e.message); }
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Méthode non autorisée' });
  if (!admin.apps.length) return res.status(500).json({ error: 'Firebase Admin non initialisé' });

  const { action, ticketId, compressed, cashier, total, payment, itemsCount } = req.body || {};
  const db = admin.firestore();

  try {
    // ---------- Enregistrement d'un ticket compressé ----------
    if (action === 'save') {
      if (!ticketId || !compressed) return res.status(400).json({ error: 'ticketId et compressed requis' });

      // Limite raisonnable : Firestore accepte 1 Mo par doc, mais on vise petit.
      if (typeof compressed !== 'string' || compressed.length > 900000) {
        return res.status(413).json({ error: 'Ticket trop volumineux' });
      }

      const docRef = db.collection('tickets').doc(ticketId);
      const existing = await docRef.get();
      if (existing.exists) {
        return res.status(200).json({ success: true, message: 'Ticket déjà existant' });
      }

      // Document unique, minimal :
      // - compressed : base64 gzip
      // - métadonnées utiles pour requêtes (date, caissier, total, paiement)
      await docRef.set({
        compressed,                       // champ principal (string)
        cashier: cashier || null,
        total: Number(total) || 0,
        payment: payment || 'cash',
        itemsCount: Number(itemsCount) || 0,
        createdAt: admin.firestore.FieldValue.serverTimestamp()
      });

      return res.status(200).json({ success: true, message: 'Ticket enregistré' });
    }

    // ---------- Relecture d'un ticket ----------
    if (action === 'get') {
      if (!ticketId) return res.status(400).json({ error: 'ticketId requis' });
      const docRef = db.collection('tickets').doc(ticketId);
      const snap = await docRef.get();
      if (!snap.exists) return res.status(404).json({ error: 'Ticket introuvable' });
      const data = snap.data();
      return res.status(200).json({
        success: true,
        compressed: data.compressed,
        cashier: data.cashier || null,
        total: data.total || 0,
        payment: data.payment || 'cash',
        itemsCount: data.itemsCount || 0,
        createdAt: data.createdAt ? data.createdAt.toDate().toISOString() : null
      });
    }

    return res.status(400).json({ error: 'Action inconnue' });
  } catch (err) {
    console.error('API tickets:', err);
    return res.status(500).json({ error: 'Erreur interne', details: err.message });
  }
}
