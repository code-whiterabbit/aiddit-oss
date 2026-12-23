// Who the money goes to: a shop by its host name, a marketplace seller by the store name in the link.
// Only the store is kept. Product numbers, search words and everything else in the link are dropped.
const id = "([a-z0-9][\\w.-]{1,39})(?:/|$)", num = "(\\d{1,15})(?:/|$)";
const path = (host, pattern, name = host) => ({ host: RegExp("^(?:www\\.|m\\.)?" + host.replaceAll(".", "\\.") + "$"), path: RegExp("^" + pattern, "i"), name });
const stores = [
  path("smartstore.naver.com", "/" + id), path("storefarm.naver.com", "/" + id, "smartstore.naver.com"), path("brand.naver.com", "/" + id),
  path("minishop.gmarket.co.kr", "/" + id), path("gmarket.co.kr", "/n/minishop/" + id, "minishop.gmarket.co.kr"), path("stores.auction.co.kr", "/" + id),
  path("shop.11st.co.kr", "/(?:stores?/)?" + id), path("store.kakao.com", "/" + id),
  path("shop.coupang.com", "/(?:vid/)?(A\\d{8})(?:/|$)"), path("store.coupang.com", "/vp/vendors/(A\\d{8})(?:/|$)", "shop.coupang.com"),
  path("lotteon.com", "/p/display/seller/sellerShop/(L[A-Z]\\d{4,12})(?:/|$)"), path("idus.com", "/(?:v2|w)/artist/([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})(?:/|$)"),
  path("booking.naver.com", "/booking/\\d+/bizes/" + num), path("nol.yanolja.com", "/stay/domestic/" + num, "yanolja.com"), path("yeogi.com", "/domestic-accommodations/" + num),
  path("booking.com", "/hotel/([a-z]{2}/[a-z0-9-]{2,80})(?:\\.[a-z-]{2,5})?\\.html$"), path("agoda.com", "/(?:[a-z]{2}-[a-z]{2}/)?([a-z0-9_-]{2,80}/hotel/[a-z0-9-]{2,60})\\.html$"),
  path("ebay.com", "/str/" + id), path("etsy.com", "/(?:[a-z]{2}(?:-[a-z]{2})?/)?shop/" + id), path("aliexpress.com", "/store/" + num), path("walmart.com", "/(?:global/)?seller/" + num)
];
const amazon = /^(?:www\.)?(amazon\.(?:com|ca|de|fr|es|it|nl|in|co\.uk|co\.jp|com\.au|com\.br|com\.mx))$/;
// Pages of the marketplace itself that sit where a store name would.
const reserved = /^(?:main|inflow|category|search|notice|event|api|products?|stores?|vid|vp|my|help|n)$/;
const booking = /^(?:booking\.naver|yanolja|yeogi|booking|agoda)\.com\//;
export const lodging = party => booking.test(party);
// Stores that Korean sellers name in their public filing, so the address alone can be looked up.
export const filed = party => /^(?:(?:smartstore|brand|booking)\.naver|store\.kakao|shop\.coupang|lotteon|idus)\.com\/|^(?:minishop\.gmarket|stores\.auction|shop\.11st)\.co\.kr\//.test(party);

// The shortest link that leads back to a stored name, so no part of the visited link is sent.
const links = { "yanolja.com": "nol.yanolja.com/stay/domestic/", "yeogi.com": "yeogi.com/domestic-accommodations/", "booking.naver.com": "booking.naver.com/booking/1/bizes/", "idus.com": "idus.com/v2/artist/", "lotteon.com": "lotteon.com/p/display/seller/sellerShop/",
  "ebay.com": "ebay.com/str/", "etsy.com": "etsy.com/shop/", "aliexpress.com": "aliexpress.com/store/", "walmart.com": "walmart.com/seller/" };
export function storeUrl(key) {
  const cut = key.indexOf("/"), host = key.slice(0, cut), name = key.slice(cut + 1);
  if (host.startsWith("amazon.")) return host + "/s?me=" + name.toUpperCase();
  if (host === "booking.com") return "booking.com/hotel/" + name + ".html";
  if (host === "agoda.com") return "agoda.com/" + name.replace("/", "/hotel/") + ".html";
  return (links[host] ?? host + "/") + name;
}

export function store(value) {
  let url;
  try { url = new URL(/^https?:\/\//i.test(value) ? value : "https://" + value); } catch { return null; }
  if (url.username || url.password || url.port) return null;
  const host = url.hostname.toLowerCase(), shop = amazon.exec(host)?.[1];
  if (shop) {
    const seller = url.searchParams.get("seller") ?? url.searchParams.get("me") ?? "";
    return /^A[0-9A-Z]{9,20}$/.test(seller) ? shop + "/" + seller.toLowerCase() : null;
  }
  for (const s of stores) {
    const found = s.host.test(host) && s.path.exec(url.pathname)?.[1].toLowerCase().replace("/hotel/", "/");
    // Eight digits in a row under a personal-looking name could be a phone number.
    if (found && !reserved.test(found) && !/^01[016789][-.]?\d{3,4}[-.]?\d{4}$/.test(found)) return s.name + "/" + found;
  }
  return null;
}

// Marketplaces where the page can show the seller's business number, with the marketplace's own number.
// The own number is in the footer of every page there, so it must never be read as the seller's.
const operators = [[/(?:^|\.)naver\.com$/, "2208162517"], [/(?:^|\.)coupang\.com$/, "1208800767"], [/(?:^|\.)11st\.co\.kr$/, "8158101244"], [/(?:^|\.)(?:gmarket|auction)\.co\.kr$/, "2208183676"],
  [/(?:^|\.)ssg\.com$/, "8708801143"], [/(?:^|\.)lotteon\.com$/, "5298500774"], [/(?:^|\.)idus\.com$/, "1078783297"], [/(?:^|\.)yanolja\.com$/, "8248102515"], [/(?:^|\.)yeogi\.com$/, "7428600224"]];
const all = new Set(operators.map(o => o[1]));
export function market(value) {
  try { const host = new URL(value).hostname.toLowerCase(); return operators.some(o => o[0].test(host)) ? host.replace(/^(?:www|m)\./, "") : null; } catch { return null; }
}
function valid(n) {
  const d = [...n].map(Number), sum = [1, 3, 7, 1, 3, 7, 1, 3].reduce((s, w, i) => s + w * d[i], 0) + Math.floor(d[8] * 5 / 10) + d[8] * 5 % 10;
  return !/^(\d)\1+$/.test(n) && (10 - sum % 10) % 10 === d[9];
}
export function sellerNumber(page, text) {
  if (!market(page)) return null;
  const found = new Set();
  for (const m of String(text).slice(0, 200000).matchAll(/사업자\s{0,3}(?:등록)?\s{0,3}번호[^\d]{0,40}(\d{3})\s?-?\s?(\d{2})\s?-?\s?(\d{5})(?!\d)/g)) {
    const n = m[1] + m[2] + m[3];
    if (valid(n) && !all.has(n) && n !== "1234567891") found.add(n); // The usual made-up example has a filing too.
  }
  return found.size === 1 ? [...found][0] : null;
}
