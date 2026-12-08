export default async function handler(req, res) {
  // Gestion CORS
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') return res.status(200).end();

  const SUMUP_API_KEY = process.env.SUMUP_API_KEY;
  const MERCHANT_CODE = process.env.SUMUP_MERCHANT_CODE || 'M5G3DRT7';

  // --- VÉRIFICATION DU PAIEMENT (GET) ---
  if (req.method === 'GET') {
    const { checkout_id } = req.query;
    if (!checkout_id) return res.status(400).json({ error: 'checkout_id requis' });

    try {
      const response = await fetch(`https://api.sumup.com/v0.1/checkouts/${checkout_id}`, {
        headers: { 'Authorization': `Bearer ${SUMUP_API_KEY}` }
      });
      const data = await response.json();
      
      // On renvoie uniquement le statut et les infos utiles
      return res.status(200).json({ 
        status: data.status, 
        amount: data.amount,
        checkout_reference: data.checkout_reference 
      });
    } catch (error) {
      return res.status(500).json({ error: 'Erreur vérification SumUp', details: error.message });
    }
  }

  // --- CRÉATION DU PAIEMENT (POST) ---
  if (req.method === 'POST') {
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
          description: 'Boutique Buvette MDL',
          hosted_checkout: { enabled: true },
          // AJOUT DU PANIER ICI (description détaillée pour SumUp)
          // Note: L'API SumUp Hosted Checkout ne permet pas d'afficher un panier ligne par ligne sur la page hébergée.
          // On enrichit la description pour que le client voie ce qu'il paie.
          description: `Commande MDL - ${cart.map(i => `${i.qty}x ${i.name}`).join(', ')}`,
          redirect_url: `https://lost-cyrano.github.io/success.html?ref=${checkout_reference}`
        })
      });

      const data = await response.json();
      
      if (data.hosted_checkout_url) {
        return res.status(200).json({ 
          url: data.hosted_checkout_url, 
          id: data.id // On renvoie l'ID pour la vérification
        });
      }
      return res.status(500).json({ error: 'Pas d\'URL de checkout', details: data });
    } catch (err) {
      return res.status(500).json({ error: 'Erreur appel SumUp', details: err.message });
    }
  }

  return res.status(405).json({ error: 'Méthode non autorisée' });
}
