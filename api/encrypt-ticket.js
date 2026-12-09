import crypto from 'crypto';

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Méthode non autorisée' });

  const { action, orderData, encryptedString } = req.body;
  const SECRET_KEY = process.env.MDL_SECRET_KEY;

  if (!SECRET_KEY) return res.status(500).json({ error: 'Clé de chiffrement non configurée' });

  // --- CHIFFREMENT (appelé par success.html) ---
  if (action === 'encrypt' || (!action && orderData)) {
    if (!orderData) return res.status(400).json({ error: 'Données manquantes' });
    try {
      const jsonString = JSON.stringify(orderData);
      const iv = crypto.randomBytes(12);
      const cipher = crypto.createCipheriv('aes-256-gcm', Buffer.from(SECRET_KEY, 'utf8'), iv);
      let encrypted = cipher.update(jsonString, 'utf8', 'base64');
      encrypted += cipher.final('base64');
      const authTag = cipher.getAuthTag().toString('base64');
      const combined = `${iv.toString('base64')}.${authTag}.${encrypted}`;
      return res.status(200).json({ encryptedData: combined });
    } catch (error) {
      return res.status(500).json({ error: 'Erreur de chiffrement', details: error.message });
    }
  }

  // --- DÉCHIFFREMENT (appelé par pick-up.html) ---
  if (action === 'decrypt') {
    if (!encryptedString) return res.status(400).json({ error: 'Chaîne chiffrée manquante' });
    try {
      const parts = encryptedString.split('.');
      if (parts.length !== 3) return res.status(400).json({ error: 'Format de chaîne invalide' });

      const [ivBase64, tagBase64, encryptedBase64] = parts;
      const decipher = crypto.createDecipheriv('aes-256-gcm', Buffer.from(SECRET_KEY, 'utf8'), Buffer.from(ivBase64, 'base64'));
      decipher.setAuthTag(Buffer.from(tagBase64, 'base64'));
      
      let decrypted = decipher.update(encryptedBase64, 'base64', 'utf8');
      decrypted += decipher.final('utf8');
      
      const orderData = JSON.parse(decrypted);
      return res.status(200).json({ success: true, orderData });
    } catch (error) {
      return res.status(400).json({ error: 'Impossible de déchiffrer le ticket', details: error.message });
    }
  }

  return res.status(400).json({ error: 'Action inconnue' });
}
