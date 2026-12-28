"""Idempotent Stripe catalog setup: Grimvault Pro (monthly / yearly)."""
import os
import stripe
from dotenv import load_dotenv

load_dotenv("/app/backend/.env")
stripe.api_key = os.environ.get("STRIPE_SECRET_KEY") or "sk_test_emergent"
CATALOG = [{"emergent_product_id": "grimvault_pro", "name": "Grimvault Codex Pro", "tax_code": "txcd_10103001",
            "prices": [{"lookup_key": "pro_monthly", "amount": 599, "currency": "eur", "interval": "month"},
                       {"lookup_key": "pro_yearly", "amount": 5900, "currency": "eur", "interval": "year"}]},
           {"emergent_product_id": "grimvault_adventurer", "name": "Grimvault Adventurer", "tax_code": "txcd_10103001",
            "prices": [{"lookup_key": "adv_monthly", "amount": 299, "currency": "eur", "interval": "month"},
                       {"lookup_key": "adv_yearly", "amount": 2900, "currency": "eur", "interval": "year"}]},
           {"emergent_product_id": "grimvault_player", "name": "Grimvault Giocatore", "tax_code": "txcd_10103001",
            "prices": [{"lookup_key": "player_monthly", "amount": 99, "currency": "eur", "interval": "month"},
                       {"lookup_key": "player_yearly", "amount": 1000, "currency": "eur", "interval": "year"}]},
           {"emergent_product_id": "grimvault_investigator_pack", "name": "Investigator's Handbook - Lifetime Pack", "tax_code": "txcd_10103001",
            "prices": [{"lookup_key": "inv_pack", "amount": 999, "currency": "eur"}]}]
# Loyalty prices for owners of the Investigator pack (same products, lower price).
CATALOG[0]["prices"] += [{"lookup_key": "pro_monthly_pack", "amount": 399, "currency": "eur", "interval": "month"}, {"lookup_key": "pro_yearly_pack", "amount": 3900, "currency": "eur", "interval": "year"}]
CATALOG[1]["prices"] += [{"lookup_key": "adv_monthly_pack", "amount": 199, "currency": "eur", "interval": "month"}, {"lookup_key": "adv_yearly_pack", "amount": 1900, "currency": "eur", "interval": "year"}]
# Welcome offer: first 3 months at half of the base monthly price, then the loyalty price.
COUPONS = {"pack_intro_adv": 50, "pack_intro_pro": 150}


def get_or_create_product(entry):
    for p in stripe.Product.list(active=True).auto_paging_iter():
        if p.to_dict().get("metadata", {}).get("emergent_product_id") == entry["emergent_product_id"]:
            return p
    return stripe.Product.create(name=entry["name"], tax_code=entry.get("tax_code"), metadata={"managed_by": "emergent", "emergent_product_id": entry["emergent_product_id"]})


def sync():
    for entry in CATALOG:
        product = get_or_create_product(entry)
        for p in entry["prices"]:
            existing = stripe.Price.list(lookup_keys=[p["lookup_key"]], active=True, limit=1).data
            if existing and (existing[0].unit_amount != p["amount"] or existing[0].currency != p["currency"]):
                stripe.Price.modify(existing[0].id, active=False)
                existing = []
            if not existing:
                stripe.Price.create(product=product.id, unit_amount=p["amount"], currency=p["currency"], lookup_key=p["lookup_key"], transfer_lookup_key=True, **({"recurring": {"interval": p["interval"]}} if p.get("interval") else {}))
            print(p["lookup_key"], "ok")
    for cid, off in COUPONS.items():
        try:
            stripe.Coupon.retrieve(cid)
        except stripe.error.InvalidRequestError:
            stripe.Coupon.create(id=cid, amount_off=off, currency="eur", duration="repeating", duration_in_months=3, name="Offerta Benvenuto Manuale")
        print(cid, "ok")


if __name__ == "__main__":
    sync()
