// Is this page the last screen before paying, or the one after an order went through? Decided on this machine.
// Only the answer (checkout or ordered) and a price range from 1 to 5 are ever used outside it.
const cartPage = /\/(?:[a-z]+[-_])?(?:carts?|baskets?|bag)(?:[-_/.?#]|$)/i;
const checkoutPage = /\/(?:checkouts?|onepage|order_?form|order_?sheet|shop_payment|shopping|ordpage)(?:[/.?#]|$)|route=checkout\/checkout|\/order\/order(?:form)?\.|\/(?:[a-z]{2}\/)?order(?:\?|$)|\/(?:payment|pay)(?:[/.?#]|$)/i;
const donePage = /order[-_]?(?:received|confirmation|confirmed|complete|completed|result|end|finish|success)|checkout\/(?:success|finish|onepage\/success)|thank[-_]?you|shopping\/complete|\/order\/[\w-]+\/confirmed|(?:reservation|booking|reserve)[\w/-]*(?:complete|success|confirm(?:ed|ation))/i;
const ordinary = /\/(?:product|products|goods|item|items|detail|boards?[\w-]*|bbs|content|agreement|member|review|reviews|blog|faq[\w-]*|help\w*|guide|shopinfo|pages|policy|terms|login|my-?account|mypage|account)(?:[/.?#]|$)/i;

const button = /결제\s?하기|주문\s?하기|예약\s?하기|예약\s?확정|place (?:your )?order|pay now|(?:complete|confirm|submit) (?:order|purchase|booking|payment)|confirm and pay|buy now|book now|subscribe|注文する|注文を確定|確認する|予約を確定|(?:zahlungspflichtig|kostenpflichtig) (?:bestellen|buchen)|jetzt (?:kaufen|bezahlen)|passer (?:la|ma) commande|commander|payer|realizar (?:el )?pedido|finalizar compra|pagar/i;
const method = /결제\s?(?:수단|방법)|무통장\s?입금|가상\s?계좌|payment methods?|card number|credit card|cash on delivery|bank (?:transfer|wire)|pay by |お支払い?方法|銀行振込|代金引換|zahlungsart|(?:mode|moyen) de paiement|(?:método|forma) de pago/i;
const buyer = /주문자\s?정보|예약자\s?정보|주문하시는\s?분|받으시는\s?분|받으실\s?분|받는\s?사람|배송지|(?:shipping|billing|delivery) (?:address|details)|contact information|お届け先|お客様情報|lieferadresse|rechnungsadresse|adresse de (?:livraison|facturation)|dirección de (?:envío|facturación)/i;
const total = /(?:최종|총)\s?(?:결제|주문)\s?(?:예정\s?)?금액|\border total|\bgrand total|\btotal\b[^\d]{0,12}[$€£¥]?\s?\d|合計|gesamtsumme/i;
const empty = /cart is (?:currently )?empty|장바구니가 비어|カートに(?:商品|は).{0,8}(?:ありません|空)/i;
const failed = /payment (?:process )?(?:went wrong|failed|was declined|declined)|(?:결제|주문|예약)(?:이|가|에)?\s?(?:실패|취소)|決済.{0,6}(?:失敗|エラー)|zahlung.{0,20}fehlgeschlagen|paiement.{0,20}(?:échoué|refusé)/i;
const notYet = "(?<!\\b(?:once|when|after|if|until|before|as soon as)\\s(?:\\w+\\s){0,2})";
const done = [
  /(?:주문|결제|예약|예매|구매)(?:이|가|을|를)?\s{0,3}(?:정상적으로|성공적으로)?\s{0,3}(?:완료|접수|확정)\s?(?:되었|됐|하였|했)(?:습니다|어요)/,
  RegExp(notYet + "\\b(?:thank you for (?:your (?:order|purchase|booking|reservation)|shopping)|your (?:order|booking|reservation|purchase) (?:has been |is |was )(?:now )?(?:successfully )?(?:received|placed|confirmed|completed?|processed))\\b", "i"),
  /ご注文ありがとうございま|(?:ご注文|ご予約)(?:が|を|は)?(?:完了|受け付け|承り)(?:いた)?しました|ご(?:注文|予約)完了/,
  /vielen dank für (?:ihre|deine) (?:bestellung|buchung)|bestellung (?:abgeschlossen|eingegangen|bestätigt)/i,
  /merci pour votre (?:commande|achat|réservation)|votre (?:commande|réservation) (?:est|a (?:bien )?été) (?:confirmée|enregistrée|reçue|validée)/i,
  /gracias por (?:su|tu) (?:pedido|compra|reserva)|(?:su|tu) (?:pedido|reserva) (?:ha sido|está) (?:recibid|confirmad|realizad)[oa]/i
];

export function step(url, text = "", after = false) {
  let at;
  try { const u = new URL(url); at = (u.pathname + u.search).slice(0, 2000); } catch { return ""; }
  if (at === "/") return "";
  const seen = String(text).slice(0, 100000);
  const wentWrong = failed.test(seen);
  // A thank-you sentence also stands in guides, reviews and old orders, so it needs the right address or a checkout just before.
  if (!wentWrong && done.some(d => d.test(seen)) && (donePage.test(at) || after && !ordinary.test(at) && !cartPage.test(at))) return "ordered";
  if (cartPage.test(at) || ordinary.test(at) || empty.test(seen)) return "";
  const groups = [button, method, buyer].filter(r => r.test(seen)).length;
  if (checkoutPage.test(at) || wentWrong && after && donePage.test(at)) return !seen.trim() || groups + total.test(seen) >= 2 ? "checkout" : "";
  return groups === 3 ? "checkout" : "";
}

// Rooms and visits are asked about later than parcels.
export const isBooking = (url, text) => /reserv|booking/i.test(String(url).replace(/^https?:\/\/[^/]*/, "")) || /예약자|예약\s?(?:하기|번호|확정|완료)|예약이\s?(?:완료|확정|접수)|your (?:booking|reservation)|ご予約/i.test(String(text).slice(0, 100000));

const label = /(?:최종\s?결제\s?(?:예정\s?)?금액|총\s?결제\s?(?:예정\s?)?금액|결제\s?(?:예정\s?)?금액|총\s?주문\s?금액|주문\s?총액|\bgrand total|\border total|\btotal(?: due(?: today)?| à payer| a pagar)?|お支払い?合計|合計|gesamtsumme)[^\d₩$€£¥￥]{0,20}(₩|US\$|\$|€|£|¥|￥)?\s?(\d[\d.,]*)\s?(원|円|€|KRW|USD|EUR|JPY|GBP)?/gi;
const limits = { won: [10000, 50000, 200000, 1000000], yen: [1000, 5000, 20000, 100000], other: [10, 50, 200, 1000] };
// 1 is under about 10 dollars, then up to 50, 200, 1,000 and more. 0 means no amount was found.
export function amountBand(text) {
  let band = 0;
  for (const m of String(text).slice(0, 100000).matchAll(label)) {
    const sign = m[1] ?? m[3];
    if (!sign) continue;
    const money = /₩|원|KRW/i.test(sign) ? "won" : /[¥￥円]|JPY/i.test(sign) ? "yen" : "other";
    const value = Number(money === "other" ? m[2].replace(/[.,](?=\d{3}(?:\D|$))/g, "").replace(",", ".") : m[2].replace(/[.,]/g, ""));
    if (value > 0) band = 1 + limits[money].filter(l => value >= l).length;
  }
  return band;
}

const pay = /(?:^|\.)(?:kcp\.co\.kr|inicis\.com|tosspayments\.com|toss\.im|kakaopay\.com|online-pay\.kakao\.com|payco\.com|nicepay\.co\.kr|settlebank\.co\.kr|danalpay\.com|allatpay\.com|easypay\.co\.kr|pay\.naver\.com|paypal\.com|(?:checkout|buy|pay)\.stripe\.com|klarna\.com|afterpay\.com|adyen\.com|shop\.app|squareup\.com)$/;
export const payHost = host => pay.test(host);
