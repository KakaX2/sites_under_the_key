"""
Сайт-під-ключ — Flask backend
--------------------------------
Проста Flask-програма, яка віддає односторінковий лендинг (templates/index.html)
разом зі статичними файлами (CSS/JS/зображення), приймає заявки з квіз-форми
на ендпоінт /api/lead і надсилає їх у Telegram-бота.

Налаштування Telegram — див. README.md, розділ "Заявки в Telegram".
Коротко: створи файл .env (скопіюй .env.example) і встав туди
TELEGRAM_BOT_TOKEN і TELEGRAM_CHAT_ID.

Запуск:
    python -m venv venv
    source venv/bin/activate      (Windows: venv\\Scripts\\activate)
    pip install -r requirements.txt
    python app.py

Сайт буде доступний на http://127.0.0.1:5000
"""

import os
from datetime import datetime
from pathlib import Path
import json

import requests
from dotenv import load_dotenv
from flask import Flask, render_template, request, jsonify

load_dotenv()  # підтягує змінні з файлу .env, якщо він є

app = Flask(__name__)

# Файл, куди складаються заявки з квізу (проста файлова "база", без залежностей).
LEADS_FILE = Path(__file__).parent / "leads.json"

# Дані для Telegram-бота беруться зі змінних середовища (.env), а не з коду,
# щоб токен не потрапив у Git / до третіх осіб.
TELEGRAM_BOT_TOKEN = os.environ.get("TELEGRAM_BOT_TOKEN", "").strip()
TELEGRAM_CHAT_ID = os.environ.get("TELEGRAM_CHAT_ID", "").strip()

# Діагностика при старті — одразу видно в консолі, чи підхопились дані з .env,
# без розкриття самого токена.
if TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID:
    print(f"[Telegram] Налаштовано ✅  (chat_id: {TELEGRAM_CHAT_ID}, "
          f"токен: {TELEGRAM_BOT_TOKEN[:6]}...{TELEGRAM_BOT_TOKEN[-4:]})")
else:
    print("[Telegram] ⚠️ TELEGRAM_BOT_TOKEN або TELEGRAM_CHAT_ID не знайдено. "
          "Перевір, що файл .env існує в корені проєкту (не .env.example!) "
          "і містить обидва значення.")


def _load_leads() -> list:
    if LEADS_FILE.exists():
        try:
            return json.loads(LEADS_FILE.read_text(encoding="utf-8"))
        except json.JSONDecodeError:
            return []
    return []


def _save_lead(lead: dict) -> None:
    leads = _load_leads()
    leads.append(lead)
    LEADS_FILE.write_text(
        json.dumps(leads, ensure_ascii=False, indent=2), encoding="utf-8"
    )


def _send_lead_to_telegram(lead: dict) -> tuple[bool, str]:
    """
    Надсилає заявку в Telegram-чат/канал через Bot API.
    Повертає (успіх: bool, повідомлення_про_помилку: str).
    Якщо токен/chat_id не налаштовані — тихо пропускає відправку
    (заявка все одно збережеться в leads.json).
    """
    if not TELEGRAM_BOT_TOKEN or not TELEGRAM_CHAT_ID:
        return False, "TELEGRAM_BOT_TOKEN або TELEGRAM_CHAT_ID не налаштовані в .env"

    text = (
        "🆕 <b>Нова заявка з сайту</b>\n\n"
        f"🏷️ <b>Ніша:</b> {lead['niche']}\n"
        f"📦 <b>Пакет:</b> {lead['package']}\n"
        f"💰 <b>Середній чек:</b> {lead['check']}\n"
        f"👤 <b>Ім'я:</b> {lead['name']}\n"
        f"📞 <b>Контакт:</b> {lead['contact']}\n"
    )
    if lead.get("plan"):
        text += f"⭐ <b>Обраний тариф:</b> {lead['plan']}\n"
    text += f"\n🕒 {lead['created_at']}"

    url = f"https://api.telegram.org/bot{TELEGRAM_BOT_TOKEN}/sendMessage"
    try:
        resp = requests.post(
            url,
            json={
                "chat_id": TELEGRAM_CHAT_ID,
                "text": text,
                "parse_mode": "HTML",
            },
            timeout=6,
        )
        if resp.status_code == 200 and resp.json().get("ok"):
            return True, ""
        return False, f"Telegram API повернув помилку: {resp.text}"
    except requests.RequestException as exc:
        return False, f"Не вдалося з'єднатися з Telegram: {exc}"


@app.route("/")
def index():
    """Головна сторінка лендингу."""
    return render_template("index.html")


@app.route("/api/telegram-status")
def api_telegram_status():
    """
    Діагностичний ендпоінт: відкрий у браузері http://127.0.0.1:5000/api/telegram-status
    щоб перевірити, чи підхопились TELEGRAM_BOT_TOKEN / TELEGRAM_CHAT_ID з .env,
    і чи бот справді може писати в чат (шле тестове повідомлення).
    """
    if not TELEGRAM_BOT_TOKEN or not TELEGRAM_CHAT_ID:
        return jsonify({
            "ok": False,
            "error": "TELEGRAM_BOT_TOKEN або TELEGRAM_CHAT_ID не знайдено в .env"
        }), 500

    test_lead = {
        "niche": "(тест)", "package": "(тест)", "check": "(тест)",
        "name": "(тест)", "contact": "(тест)", "plan": "",
        "created_at": datetime.utcnow().isoformat(timespec="seconds") + "Z",
    }
    ok, error = _send_lead_to_telegram(test_lead)
    if ok:
        return jsonify({"ok": True, "message": "Тестове повідомлення надіслано в Telegram ✅"})
    return jsonify({"ok": False, "error": error}), 500


@app.route("/api/lead", methods=["POST"])
def api_lead():
    """
    Приймає дані з квіз-форми (niche, package, check, name, contact, plan),
    зберігає їх у leads.json і надсилає повідомлення в Telegram-бота.
    """
    data = request.get_json(silent=True) or request.form.to_dict()

    required_fields = ["niche", "package", "check", "name", "contact"]
    missing = [f for f in required_fields if not data.get(f)]
    if missing:
        return jsonify({"ok": False, "error": f"Не вистачає полів: {', '.join(missing)}"}), 400

    lead = {
        "niche": data.get("niche", "").strip(),
        "package": data.get("package", "").strip(),
        "check": data.get("check", "").strip(),
        "name": data.get("name", "").strip(),
        "contact": data.get("contact", "").strip(),
        "plan": data.get("plan", "").strip(),
        "created_at": datetime.utcnow().isoformat(timespec="seconds") + "Z",
    }
    _save_lead(lead)

    telegram_ok, telegram_error = _send_lead_to_telegram(lead)
    if not telegram_ok:
        # Не блокуємо користувача помилкою Telegram — заявка вже збережена
        # в leads.json, її можна буде обробити вручну. Помилку лише логуємо.
        app.logger.warning("Telegram: заявку не надіслано — %s", telegram_error)

    return jsonify({"ok": True, "telegram_sent": telegram_ok})


if __name__ == "__main__":
    app.run(debug=True)