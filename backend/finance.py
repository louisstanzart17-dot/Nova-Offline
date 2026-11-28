"""Perhitungan keuangan. Semua angka dihitung dari transaksi yang tersimpan, tidak ada data karangan."""
from __future__ import annotations

from collections import defaultdict

from .db import Store
from .schedule import add_days, d, today_str

DISCRETIONARY = {"Shopping", "Entertainment", "Personal care", "Other"}


def _month(date_str: str) -> str:
    return date_str[:7]


def prev_months(month: str, n: int) -> list[str]:
    y, m = int(month[:4]), int(month[5:])
    out = []
    for i in range(n - 1, -1, -1):
        mm = m - i
        yy = y
        while mm < 1:
            mm += 12
            yy -= 1
        out.append(f"{yy}-{mm:02d}")
    return out


def summary(store: Store, month: str | None = None) -> dict:
    month = month or today_str()[:7]
    inc_all = store.list("income_transactions")
    exp_all = store.list("expense_transactions")
    inc = [x for x in inc_all if _month(x["date"]) == month]
    exp = [x for x in exp_all if _month(x["date"]) == month]
    budget = next((b for b in store.list("budgets") if b["month"] == month), None)
    savings = store.list("savings_goals")
    saved_total = sum(s["current"] for s in savings)
    income_total = sum(x["amount"] for x in inc)
    expense_total = sum(x["amount"] for x in exp)
    by_cat: dict[str, int] = defaultdict(int)
    for x in exp:
        by_cat[x["category"]] += x["amount"]
    daily: dict[str, int] = defaultdict(int)
    for x in exp:
        daily[x["date"]] += x["amount"]
    # saldo tersedia = semua pemasukan - semua pengeluaran - uang yang sudah disisihkan ke tabungan
    available = sum(x["amount"] for x in inc_all) - sum(x["amount"] for x in exp_all) - saved_total
    spending_budget = budget["spending_budget"] if budget else 0
    flexible_budget = budget["flexible_budget"] if budget else 0
    flexible_spent = sum(v for k, v in by_cat.items() if k in DISCRETIONARY)
    history = []
    for m in prev_months(month, 6):
        history.append({
            "month": m,
            "income": sum(x["amount"] for x in inc_all if _month(x["date"]) == m),
            "expense": sum(x["amount"] for x in exp_all if _month(x["date"]) == m),
        })
    return {
        "month": month,
        "income": income_total,
        "expense": expense_total,
        "month_balance": income_total - expense_total,
        "available_balance": available,
        "savings_total": saved_total,
        "budget": budget,
        "spending_budget": spending_budget,
        "remaining_budget": (spending_budget - expense_total) if budget else None,
        "flexible_budget": flexible_budget,
        "flexible_spent": flexible_spent,
        "flexible_remaining": (flexible_budget - flexible_spent) if budget else None,
        "by_category": dict(by_cat),
        "daily_expense": dict(sorted(daily.items())),
        "history": history,
        "transaction_count": len(inc) + len(exp),
    }


def monthly_savings_need(store: Store, today: str | None = None) -> int:
    """Berapa yang perlu disisihkan per bulan untuk semua target tabungan yang punya tanggal target."""
    today = today or today_str()
    need = 0
    for s in store.list("savings_goals"):
        remaining = s["target"] - s["current"]
        if remaining <= 0 or not s.get("target_date"):
            continue
        days = max(1, (d(s["target_date"]) - d(today)).days)
        months = max(1, round(days / 30))
        need += -(-remaining // months)
    return need


def evaluate_purchase(store: Store, name: str, price: int, priority: str = "normal") -> dict:
    """Penasihat reward: jujur, menjelaskan alasan, tidak pernah menekan untuk membeli."""
    s = summary(store)
    available = s["available_balance"]
    need = monthly_savings_need(store)
    reasons: list[str] = []
    verdict = "within_budget"
    if s["transaction_count"] == 0 and not s["budget"]:
        return {
            "verdict": "unknown", "name": name, "price": price,
            "message": "Belum ada data keuangan bulan ini, jadi aku belum bisa menilai dengan jujur. Catat dulu pemasukan dan pengeluaranmu ya.",
            "reasons": [], "numbers": {"available_balance": available},
            "note": "Keputusan akhir tetap di tanganmu.",
        }
    if price > available:
        verdict = "save_more"
        reasons.append(f"Harganya Rp{price:,} melebihi saldo tersedia Rp{available:,}.".replace(",", "."))
    else:
        after = available - price
        if need and after < need:
            verdict = "wait"
            reasons.append(f"Setelah membeli, sisa saldo Rp{after:,} kurang dari kebutuhan tabungan bulan ini Rp{need:,}.".replace(",", "."))
        if s["flexible_remaining"] is not None and price > max(0, s["flexible_remaining"]):
            verdict = "wait" if verdict == "within_budget" else verdict
            reasons.append(f"Sisa budget fleksibel bulan ini Rp{max(0, s['flexible_remaining']):,}, belum cukup untuk Rp{price:,}.".replace(",", "."))
        if s["spending_budget"] and s["remaining_budget"] is not None and price > max(0, s["remaining_budget"]):
            verdict = "wait" if verdict == "within_budget" else verdict
            reasons.append(f"Sisa budget bulanan Rp{max(0, s['remaining_budget']):,} tidak cukup menampung ini.".replace(",", "."))
        if price > 0.5 * available and verdict == "within_budget":
            verdict = "wait"
            reasons.append("Harganya lebih dari separuh saldo tersedia. Menunggu sebentar bisa membuat keuanganmu lebih longgar.")
    if verdict == "within_budget":
        reasons.append("Masih masuk dalam saldo, budget fleksibel, dan target tabunganmu bulan ini.")
    label = {"within_budget": "Masih masuk budget", "wait": "Lebih baik tunggu dulu", "save_more": "Tabung lebih banyak dulu", "unknown": ""}[verdict]
    return {
        "verdict": verdict, "label": label, "name": name, "price": price, "priority": priority,
        "reasons": reasons,
        "numbers": {
            "available_balance": available, "monthly_savings_need": need,
            "flexible_remaining": s["flexible_remaining"], "budget_remaining": s["remaining_budget"],
        },
        "note": "Ini hanya saran berdasarkan catatanmu. Keputusan akhir selalu ada di tanganmu, dan tidak perlu terburu-buru.",
    }


def suggest_reward_budget(store: Store) -> int:
    """Saran anggaran hadiah: sebagian kecil dari sisa budget fleksibel, tidak pernah melebihi 10% saldo tersedia."""
    s = summary(store)
    cap = max(0, int(s["available_balance"] * 0.10))
    flex = s["flexible_remaining"]
    if flex is None:
        return (cap // 5000) * 5000
    return (min(cap, max(0, flex)) // 5000) * 5000
