import "server-only";

/**
 * To'lov tizimlari. Kalitlar faqat .env da (serverda chmod 600), kodda yoki bazada saqlanmaydi.
 * Kalit bo'lmasa tizim o'chiq hisoblanadi va endpointlar 503 qaytaradi.
 *
 *  CLICK_SERVICE_ID, CLICK_MERCHANT_ID, CLICK_SECRET_KEY  — Click Merchant kabinetidan
 *  PAYME_MERCHANT_ID, PAYME_KEY                           — Payme Business kabinetidan (test rejimida PAYME_TEST_KEY)
 *
 * ⚠ Jonli ishga tushirishdan oldin Click/Payme sandbox testlaridan o'tkazish shart.
 */
export const clickConfig = () => {
  const { CLICK_SERVICE_ID, CLICK_MERCHANT_ID, CLICK_SECRET_KEY } = process.env;
  return CLICK_SERVICE_ID && CLICK_MERCHANT_ID && CLICK_SECRET_KEY
    ? { serviceId: CLICK_SERVICE_ID, merchantId: CLICK_MERCHANT_ID, secret: CLICK_SECRET_KEY }
    : null;
};

export const paymeConfig = () => {
  const { PAYME_MERCHANT_ID, PAYME_KEY } = process.env;
  return PAYME_MERCHANT_ID && PAYME_KEY ? { merchantId: PAYME_MERCHANT_ID, key: PAYME_KEY } : null;
};

export const paymentProviders = () => [clickConfig() && "Click", paymeConfig() && "Payme"].filter(Boolean) as string[];
