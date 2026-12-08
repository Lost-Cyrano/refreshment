export default async function handler(req, res) {
  // CORS (utile si le front est sur GitHub Pages et la fonction sur Vercel)
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Méthode non autorisée' });

  const { amount } = req.body || {};
  if (!amount || amount <= 0) {
    return res.status(400).json({ error: 'Montant invalide' });
  }

  const SUMUP_API_KEY = process.env.SUMUP_API_KEY;      // variable d'environnement Vercel
  const MERCHANT_CODE = process.env.SUMUP_MERCHANT_CODE || 'M5G3DRT7';

  if (!SUMUP_API_KEY) {
    return res.status(500).json({ error: 'Clé API SumUp non configurée côté serveur' });
  }

  try {
    const response = await fetch('https://api.sumup.com/v0.1/checkouts', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${SUMUP_API_KEY}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        checkout_reference: 'MDL-' + Date.now(),
        amount: Number(amount),
        currency: 'EUR',
        merchant_code: MERCHANT_CODE,
        description: 'Boutique Buvette MDL',
        hosted_checkout: { enabled: true },
        redirect_url: req.headers.origin + '/success.html'
      })
    });

    const data = await response.json();
    console.log('Réponse SumUp:', data);

    if (data.hosted_checkout_url) {
      return res.status(200).json({ url: data.hosted_checkout_url });
    }
    return res.status(500).json({ error: 'Pas d\'URL de checkout', details: data });
  } catch (err) {
    console.error('Erreur appel SumUp:', err);
    return res.status(500).json({ error: 'Erreur appel SumUp', details: err.message });
  }
}
