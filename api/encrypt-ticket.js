import crypto from 'crypto';

export default async function handler(req, res) {
  // Gestion des CORS
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Méthode non autorisée' });

  const { orderData } = req.body;
  const SECRET_KEY = process.env.MDL_SECRET_KEY;

  if (!orderData) return res.status(400).json({ error: 'Données manquantes' });
  if (!SECRET_KEY) return res.status(500).json({ error: 'Clé de chiffrement non configurée' });

  try {
    const jsonString = JSON.stringify(orderData);
    
    // Chiffrement AES-256-GCM
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', Buffer.from(SECRET_KEY, 'utf8'), iv);
    let encrypted = cipher.update(jsonString, 'utf8', 'base64');
    encrypted += cipher.final('base64');
    const authTag = cipher.getAuthTag().toString('base64');

    // Format final : IV.Tag.Données (tout en Base64)
    const combined = `${iv.toString('base64')}.${authTag}.${encrypted}`;
    
    return res.status(200).json({ encryptedData: combined });
  } catch (error) {
    return res.status(500).json({ error: 'Erreur de chiffrement', details: error.message });
  }
}
