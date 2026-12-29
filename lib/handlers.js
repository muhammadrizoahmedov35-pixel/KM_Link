'use strict';
const { CODE_PATTERN, normalizeUrl, createLink, resolveLink } = require('./links');

function prepare(res) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
}
function failure(res, error) {
  // Parol, SQL parametrlar va asl havolani log yoki javobga yozmaymiz.
  console.error('KM Link server error:', error?.code || 'UNKNOWN');
  const unavailable = error?.code === 'DB_CONFIG';
  const exhausted = error?.code === 'CODE_RETRY_LIMIT';
  return res.status(unavailable || exhausted ? 503 : 500).json({
    error: unavailable ? "TiDB server sozlamalari to‘ldirilmagan." :
      exhausted ? "Qisqa kod yaratilmadi. Qayta urinib ko‘ring." :
        "Serverda xatolik. Birozdan keyin qayta urinib ko‘ring."
  });
}

function createHandler(getDb, makeCode) {
  return async function handler(req, res) {
    prepare(res);
    if (req.method !== 'POST') {
      res.setHeader('Allow', 'POST');
      return res.status(405).json({ error: 'Faqat POST so‘rovi qabul qilinadi.' });
    }
    let body = req.body;
    if (typeof body === 'string') {
      if (body.length > 4096) return res.status(413).json({ error: 'So‘rov juda katta.' });
      try { body = JSON.parse(body); } catch { return res.status(400).json({ error: 'JSON formati noto‘g‘ri.' }); }
    }
    const url = normalizeUrl(body?.url);
    if (!url) return res.status(400).json({
      error: 'http:// yoki https:// bilan boshlanadigan, 500 belgidan oshmaydigan haqiqiy havola kiriting.'
    });
    try {
      const code = await createLink(getDb(), url, makeCode);
      return res.status(201).json({ code, path: '/' + code });
    } catch (error) { return failure(res, error); }
  };
}

function goHandler(getDb) {
  return async function handler(req, res) {
    prepare(res);
    if (req.method !== 'GET') {
      res.setHeader('Allow', 'GET');
      return res.status(405).send('Faqat GET so‘rovi qabul qilinadi.');
    }
    const code = req.query?.code;
    if (typeof code !== 'string' || !CODE_PATTERN.test(code)) {
      return res.status(404).send('Havola topilmadi.');
    }
    try {
      const url = await resolveLink(getDb(), code);
      if (!url) return res.status(404).send('Havola topilmadi yoki o‘chirilgan.');
      res.setHeader('Location', url);
      return res.status(302).end();
    } catch (error) { return failure(res, error); }
  };
}
module.exports = { createHandler, goHandler };
