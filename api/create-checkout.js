import crypto from 'crypto';

export default async function handler(req, res) {
  // Gestion des CORS pour autoriser GitHub Pages à communiquer avec Vercel
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') return res.status(200).end();

  // Récupération des variables d'environnement
  const SUMUP_API_KEY = process.env.SUMUP_API_KEY;
  const MERCHANT_CODE = process.env.SUMUP_MERCHANT_CODE;
  const SECRET_KEY = process.env.MDL_SECRET_KEY; // Doit faire 32 caractères

  // ============================================================
  // ROUTE 1 : CHIFFREMENT DES DONNÉES POUR LE QR CODE
  // ============================================================
  if (req.method === 'POST' && req.url.includes('/encrypt-ticket')) {
    const { orderData } = req.body;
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

  // ============================================================
  // ROUTE 2 : VÉRIFICATION DU PAIEMENT SUMUP (GET)
  // ============================================================
  if (req.method === 'GET') {
    const { checkout_id } = req.query;
    if (!checkout_id) return res.status(400).json({ error: 'checkout_id requis' });

    try {
      const response = await fetch(`https://api.sumup.com/v0.1/checkouts/${checkout_id}`, {
        headers: { 'Authorization': `Bearer ${SUMUP_API_KEY}` }
      });
      const data = await response.json();
      
      return res.status(200).json({ 
        status: data.status, 
        amount: data.amount,
        checkout_reference: data.checkout_reference 
      });
    } catch (error) {
      return res.status(500).json({ error: 'Erreur vérification SumUp', details: error.message });
    }
  }

  // ============================================================
  // ROUTE 3 : CRÉATION DU PAIEMENT SUMUP (POST)
  // ============================================================
  if (req.method === 'POST' && !req.url.includes('/encrypt-ticket')) {
    const { amount, cart, checkout_reference } = req.body;
    if (!amount || amount <= 0) return res.status(400).json({ error: 'Montant invalide' });

    try {
      const response = await fetch('https://api.sumup.com/v0.1/checkouts', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${SUMUP_API_KEY}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          checkout_reference: checkout_reference,
          amount: Number(amount),
          currency: 'EUR',
          merchant_code: MERCHANT_CODE,
          description: `Commande MDL - ${cart.map(i => `${i.qty}x ${i.name}`).join(', ')}`,
          hosted_checkout: { enabled: true },
          redirect_url: `https://refreshment-nu.vercel.app/success.html?ref=${checkout_reference}`
        })
      });

      const data = await response.json();
      
      if (data.hosted_checkout_url) {
        return res.status(200).json({ url: data.hosted_checkout_url, id: data.id });
      }
      return res.status(500).json({ error: 'Pas d\'URL de checkout', details: data });
    } catch (err) {
      return res.status(500).json({ error: 'Erreur appel SumUp', details: err.message });
    }
  }

  return res.status(405).json({ error: 'Méthode non autorisée' });
}
