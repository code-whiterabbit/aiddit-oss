import test from "node:test";
import assert from "node:assert/strict";
import { store, sellerNumber } from "../party.js";

test("a marketplace link names its store, and nothing below the store is kept", () => {
  for (const [url, want] of [
    ["https://smartstore.naver.com/Good_Shop/products/1234567?NaPm=secret", "smartstore.naver.com/good_shop"],
    ["https://m.smartstore.naver.com/good_shop", "smartstore.naver.com/good_shop"],
    ["http://storefarm.naver.com/good_shop/", "smartstore.naver.com/good_shop"],
    ["https://brand.naver.com/somebrand/products/1", "brand.naver.com/somebrand"],
    ["https://minishop.gmarket.co.kr/testmall", "minishop.gmarket.co.kr/testmall"],
    ["https://m.gmarket.co.kr/n/minishop/testmall/sellerinfo", "minishop.gmarket.co.kr/testmall"],
    ["http://stores.auction.co.kr/abc123", "stores.auction.co.kr/abc123"],
    ["https://shop.11st.co.kr/store/abc", "shop.11st.co.kr/abc"],
    ["https://shop.11st.co.kr/stores/12345", "shop.11st.co.kr/12345"],
    ["https://store.kakao.com/abc/products/9", "store.kakao.com/abc"],
    ["https://shop.coupang.com/vid/A00200629", "shop.coupang.com/a00200629"],
    ["https://shop.coupang.com/A00200629?source=x", "shop.coupang.com/a00200629"],
    ["https://store.coupang.com/vp/vendors/A00200629/products", "shop.coupang.com/a00200629"],
    ["https://www.lotteon.com/p/display/seller/sellerShop/LD453929", "lotteon.com/ld453929"],
    ["https://www.idus.com/v2/artist/00000000-0000-4000-8000-000000000001/product", "idus.com/00000000-0000-4000-8000-000000000001"],
    ["https://m.booking.naver.com/booking/13/bizes/123456/items/7", "booking.naver.com/123456"],
    ["https://nol.yanolja.com/stay/domestic/10062799?checkInDate=2026-12-30", "yanolja.com/10062799"],
    ["https://www.yeogi.com/domestic-accommodations/62438", "yeogi.com/62438"],
    ["https://www.booking.com/hotel/kr/some-hotel.ko.html?aid=1", "booking.com/kr/some-hotel"],
    ["https://www.agoda.com/ko-kr/some-hotel/hotel/seoul-kr.html", "agoda.com/some-hotel/seoul-kr"],
    ["https://www.amazon.com/sp?seller=A2L77EE7U53NWQ&asin=B0", "amazon.com/a2l77ee7u53nwq"],
    ["https://www.amazon.co.uk/s?me=A2L77EE7U53NWQ", "amazon.co.uk/a2l77ee7u53nwq"],
    ["https://www.ebay.com/str/niceshop", "ebay.com/niceshop"],
    ["https://www.etsy.com/uk/shop/NiceShop?ref=x", "etsy.com/niceshop"],
    ["https://www.aliexpress.com/store/1101234567", "aliexpress.com/1101234567"],
    ["https://www.walmart.com/global/seller/101234", "walmart.com/101234"]
  ]) assert.equal(store(url), want, url);
});
test("links that do not name a store, and private sellers, give nothing", () => {
  for (const url of [
    "https://smartstore.naver.com/main/products/1", "https://smartstore.naver.com/", "https://www.coupang.com/vp/products/1?vendorItemId=2", "https://www.11st.co.kr/products/1",
    "https://item.gmarket.co.kr/Item?goodscode=1", "https://www.amazon.com/dp/B0ABCDEFGH", "https://www.ebay.com/itm/1", "https://www.ebay.com/usr/kim_private",
    "https://www.airbnb.com/rooms/1", "https://www.etsy.com/listing/1/x", "https://blog.naver.com/kim", "https://www.instagram.com/kim", "https://shop.kr/store/a", "https://evil.com/smartstore.naver.com/a",
    "https://smartstore.naver.com.evil.com/a", "https://a:b@smartstore.naver.com/x", "https://smartstore.naver.com/010-1234-5678", "https://smartstore.naver.com/%EA%B9%80", "", undefined
  ]) assert.equal(store(url), null, String(url));
});
test("the seller's number is read from a marketplace page, never the marketplace's own", () => {
  // Layouts taken from Idus, Gmarket and Gmarket mini shop pages; the numbers are made up.
  const own = "사업자등록번호 : 107-87-83297 통신판매업신고 : 2023-서울서초-2114호";
  assert.equal(sellerNumber("https://www.idus.com/v2/product/x", "판매 작가 정보\n사업자등록번호\n124-81-00998\n통신판매업신고번호\n2022-전주완산-0515\n" + own), "1248100998");
  assert.equal(sellerNumber("https://www.idus.com/v2/product/x", "- term: 사업자등록번호\n- definition: 124-81-00998\n- text: " + own), "1248100998");
  assert.equal(sellerNumber("https://m.gmarket.co.kr/n/minishop/abc/sellerinfo", "상호 가게\n사업자번호 1248100998\n통신판매번호 2019-서울강남-1"), "1248100998");
  assert.equal(sellerNumber("https://www.idus.com/v2/product/x", own), null, "only the marketplace");
  assert.equal(sellerNumber("https://www.idus.com/v2/product/x", "사업자등록번호 124-81-00998 ... 사업자등록번호 999-00-00035"), null, "two sellers");
  assert.equal(sellerNumber("https://www.idus.com/v2/product/x", "사업자등록번호 124-81-00999"), null, "wrong check digit");
  assert.equal(sellerNumber("https://item.gmarket.co.kr/Item?goodscode=1", "상품번호 : 1248100998 연락처 010-1248-1009"), null, "no label");
  assert.equal(sellerNumber("https://shop.kr/", "사업자등록번호 124-81-00998"), null, "not a marketplace");
});
