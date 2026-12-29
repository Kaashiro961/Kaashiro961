"""PayPal REST client for Grimvault: OAuth, catalog (products and billing plans), orders, subscriptions, webhooks."""
import json
import os
import time

import httpx

# Prices in EUR, VAT included, decided only here. Keys match the plan lookup keys of the app.
PRICES = {"player_monthly": "0.99", "player_yearly": "10.00", "adv_monthly": "2.99", "adv_yearly": "29.00", "pro_monthly": "5.99", "pro_yearly": "59.00",
          "adv_monthly_pack": "1.99", "adv_yearly_pack": "19.00", "pro_monthly_pack": "4.99", "pro_yearly_pack": "49.00", "inv_pack": "9.99"}
# Welcome offer for handbook owners (30 days after buying it): half price for 3 months; yearly = 3 half months + 7 full months.
INTRO = {"adv_monthly": "1.49", "pro_monthly": "2.99", "adv_yearly": "25.50", "pro_yearly": "50.00"}
CATALOG = "v2"  # bump when prices change: new PayPal plans are created, existing subscriptions keep theirs
NAMES = {"player": "Grimvault Giocatore", "adv": "Grimvault Avventuriero", "pro": "Grimvault Master", "inv": "Pacchetto Investigatore a Vita"}
EVENTS = ["PAYMENT.SALE.COMPLETED", "PAYMENT.SALE.REFUNDED", "PAYMENT.SALE.REVERSED", "BILLING.SUBSCRIPTION.ACTIVATED", "BILLING.SUBSCRIPTION.CANCELLED",
          "BILLING.SUBSCRIPTION.SUSPENDED", "BILLING.SUBSCRIPTION.EXPIRED", "BILLING.SUBSCRIPTION.PAYMENT.FAILED", "BILLING.SUBSCRIPTION.UPDATED",
          "PAYMENT.CAPTURE.COMPLETED", "PAYMENT.CAPTURE.DENIED", "PAYMENT.CAPTURE.DECLINED", "PAYMENT.CAPTURE.REFUNDED", "PAYMENT.CAPTURE.REVERSED"]

_token: dict = {}
_client = httpx.AsyncClient(timeout=25)


class PayPalError(Exception):
    def __init__(self, status: int, text: str):
        super().__init__(f"PayPal {status}: {text[:300]}")
        self.status = status


_found: dict = {}


def mode() -> str:
    """Live or Sandbox follows the saved credentials (live keys only work on the live API); PAYPAL_MODE can force either."""
    forced = os.environ.get("PAYPAL_MODE")
    return forced if forced in ("live", "sandbox") else _found.get("mode", "sandbox")


def base(m: str | None = None) -> str:
    return "https://api-m.paypal.com" if (m or mode()) == "live" else "https://api-m.sandbox.paypal.com"


def manage_url(m: str | None = None) -> str:
    """Where a buyer fixes the card or stops an automatic payment."""
    return "https://www.paypal.com/myaccount/autopay/" if (m or mode()) == "live" else "https://www.sandbox.paypal.com/myaccount/autopay/"


async def token() -> str:
    cid = os.environ["PAYPAL_CLIENT_ID"]
    if _token.get("cid") == cid and _token.get("exp", 0) > time.time() + 60:
        return _token["value"]
    forced = os.environ.get("PAYPAL_MODE")
    tries = [forced] if forced in ("live", "sandbox") else ["live", "sandbox"]
    for m in tries:
        try:
            r = await _client.post(f"{base(m)}/v1/oauth2/token", auth=(cid, os.environ["PAYPAL_CLIENT_SECRET"]), data={"grant_type": "client_credentials"}, headers={"Accept": "application/json"})
        except httpx.HTTPError as exc:
            raise PayPalError(0, f"network: {exc}")
        if r.status_code == 401 and m != tries[-1]:
            continue
        if r.is_error:
            raise PayPalError(r.status_code, r.text)
        body = r.json()
        _found["mode"] = m
        _token.update(value=body["access_token"], exp=time.time() + body["expires_in"], cid=cid)
        return _token["value"]
    raise PayPalError(401, "no valid credentials")


async def call(method: str, path: str, body=None, request_id: str | None = None, content: bytes | None = None):
    headers = {"Accept": "application/json", "Content-Type": "application/json", "Authorization": f"Bearer {await token()}"}
    if request_id:
        headers["PayPal-Request-Id"] = request_id[:100]
    try:
        r = await _client.request(method, base() + path, json=body if content is None else None, content=content, headers=headers)
    except httpx.HTTPError as exc:  # network failure: reported like any PayPal error, so callers retry instead of losing it
        raise PayPalError(0, f"network: {exc}")
    if r.is_error:
        raise PayPalError(r.status_code, r.text)
    return r.json() if r.content else {}


def link(data: dict, *rels: str) -> str:
    return next((x["href"] for rel in rels for x in data.get("links", []) if x.get("rel") == rel), "")


def plan_body(product_id: str, key: str, intro: bool, trial: bool = False) -> dict:
    unit = "MONTH" if "monthly" in key else "YEAR"
    regular = PRICES[f"{key}_pack"] if intro else PRICES[key]
    cycles = [{"frequency": {"interval_unit": "DAY", "interval_count": 14}, "tenure_type": "TRIAL", "sequence": 1, "total_cycles": 1,
               "pricing_scheme": {"fixed_price": {"currency_code": "EUR", "value": "0"}}}] if trial else []
    if intro:  # monthly: 3 discounted months; yearly: the first discounted year
        cycles.append({"frequency": {"interval_unit": unit, "interval_count": 1}, "tenure_type": "TRIAL", "sequence": len(cycles) + 1, "total_cycles": 3 if unit == "MONTH" else 1,
                       "pricing_scheme": {"fixed_price": {"currency_code": "EUR", "value": INTRO[key]}}})
    cycles.append({"frequency": {"interval_unit": unit, "interval_count": 1}, "tenure_type": "REGULAR", "sequence": len(cycles) + 1, "total_cycles": 0,
                   "pricing_scheme": {"fixed_price": {"currency_code": "EUR", "value": regular}}})
    label = {"MONTH": "mensile", "YEAR": "annuale"}[unit]
    return {"product_id": product_id, "name": f"{NAMES[key.split('_')[0]]} {label}{' (offerta benvenuto)' if intro else ''}{' + 14 giorni gratis' if trial else ''}"[:127],
            "description": "Prezzo in EUR, IVA inclusa", "status": "ACTIVE", "billing_cycles": cycles,
            "payment_preferences": {"auto_bill_outstanding": True, "payment_failure_threshold": 2}}


def plan_keys() -> list[tuple[str, str, bool, bool]]:
    """(plan id key, price key, welcome offer, 14-day free trial) for every recurring price."""
    out = [(k, k, False) for k in PRICES if k != "inv_pack"] + [(f"{k}_intro", k, True) for k in INTRO]
    return [(a, b, c, False) for a, b, c in out] + [(f"{a}_trial", b, c, True) for a, b, c in out]


async def ensure_catalog(cfg: dict) -> dict:
    """Creates the missing products and plans (idempotent by request id); returns the updated config."""
    prods, plans = dict(cfg.get("products") or {}), dict(cfg.get("plans") or {}) if cfg.get("catalog") == CATALOG else {}
    for fam in ("player", "adv", "pro"):
        if fam not in prods:
            p = await call("POST", "/v1/catalogs/products", {"name": NAMES[fam], "description": "Abbonamento Grimvault, prezzi IVA inclusa", "type": "SERVICE", "category": "SOFTWARE"},
                           request_id=f"gv-product-{fam}-{mode()}-v1")
            prods[fam] = p["id"]
    for pid, key, intro, trial in plan_keys():
        if pid not in plans:
            body = plan_body(prods[key.split("_")[0]], key, intro, trial)
            p = await call("POST", "/v1/billing/plans", body, request_id=f"gv-plan-{pid}-{mode()}-{CATALOG}")
            plans[pid] = p["id"]
    return {**cfg, "products": prods, "plans": plans, "catalog": CATALOG}


async def ensure_webhook(url: str, known: dict) -> str:
    if known.get(url):
        return known[url]
    hooks = (await call("GET", "/v1/notifications/webhooks")).get("webhooks", [])
    found = next((h for h in hooks if h.get("url") == url), None)
    if found:
        return found["id"]
    return (await call("POST", "/v1/notifications/webhooks", {"url": url, "event_types": [{"name": e} for e in EVENTS]}))["id"]


async def verify_webhook(headers, raw: bytes, webhook_id: str) -> bool:
    need = ["paypal-transmission-id", "paypal-transmission-time", "paypal-cert-url", "paypal-auth-algo", "paypal-transmission-sig"]
    if not webhook_id or any(not headers.get(h) for h in need):
        return False
    env = {"transmission_id": headers["paypal-transmission-id"], "transmission_time": headers["paypal-transmission-time"], "cert_url": headers["paypal-cert-url"],
           "auth_algo": headers["paypal-auth-algo"], "transmission_sig": headers["paypal-transmission-sig"], "webhook_id": webhook_id}
    body = json.dumps(env, separators=(",", ":")).encode()[:-1] + b',"webhook_event":' + raw + b"}"
    res = await call("POST", "/v1/notifications/verify-webhook-signature", content=body)
    return res.get("verification_status") == "SUCCESS"
