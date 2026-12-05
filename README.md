# UC Bot — Telegram Mini App для продажи UC (PUBG Mobile)

Полнофункциональный каркас Telegram-бота + Mini App для продажи UC (Unknown Cash) в PUBG Mobile.
Архитектура спроектирована так, чтобы **подключить реальные данные заказчика (ключи эквайринга, цены, источник UC) без переписывания кода**.

## 🏗 Архитектура

```
uc-bot/
├── bot/                 # Telegram Bot (aiogram 3.x)
│   ├── main.py         # Точка входа, handlers
│   └── config.py       # Настройки бота
├── backend/            # FastAPI Backend
│   ├── main.py         # FastAPI app, маршруты
│   ├── models.py       # SQLAlchemy модели
│   ├── schemas.py      # Pydantic схемы
│   ├── database.py     # Асинхронная БД (SQLite/PostgreSQL)
│   ├── services.py     # Бизнес-логика (заказы, платежи, доставка)
│   ├── payments/       # Платежные провайдеры (pluggable)
│   │   ├── __init__.py     # Базовый класс + фабрика
│   │   ├── liqpay.py       # ✅ LiqPay (карты UAH) - готово
│   │   ├── nowpayments.py  # ✅ NOWPayments (крипта) - готово
│   │   ├── wayforpay.py    # 🔧 Заготовка
│   │   ├── fondy.py        # 🔧 Заготовка
│   │   ├── monobank.py     # 🔧 Заготовка
│   │   └── cryptocloud.py  # 🔧 Заготовка
│   └── config.py       # Настройки (pydantic-settings)
├── miniapp/            # Telegram Mini App (HTML/CSS/JS)
│   ├── index.html      # Главная страница (каталог + оформление)
│   ├── order.html      # Страница статуса заказа
│   ├── styles.css      # Тёмная тема (нейтральные цвета)
│   └── app.js          # Логика Mini App
├── scripts/
│   └── seed_db.py      # Наполнение БД демо-данными
├── docker-compose.yml  # Запуск одной командой
├── Dockerfile.backend  # Backend контейнер
├── Dockerfile.bot      # Bot контейнер
├── requirements.txt    # Python зависимости
└── .env.example        # Все переменные окружения
```

## 🚀 Быстрый старт (локальная разработка)

### 1. Клонируйте и настройте окружение

```bash
cd uc-bot
cp .env.example .env
# Отредактируйте .env - минимум заполните:
# BOT_TOKEN=your_bot_token_from_botfather
# MINI_APP_URL=http://localhost:8000/app
# ADMIN_CHAT_ID=your_telegram_user_id
```

### 2. Запустите через Docker Compose

```bash
docker-compose up --build
```

Это запустит:
- **Backend** на `http://localhost:8000`
- **Mini App** на `http://localhost:8000/app`
- **Bot** (polling mode)

### 3. Наполните БД демо-данными

```bash
docker-compose exec backend python scripts/seed_db.py
```

### 4. Проверьте

- Откройте `http://localhost:8000/health` — должен вернуть `{"status":"ok"}`
- Откройте `http://localhost:8000/api/catalog` — вернёт список пакетов UC
- Напишите боту `/start` — должна открыться Mini App

---

## ⚙️ Переменные окружения (.env)

| Переменная | Описание | Обязательна |
|------------|----------|-------------|
| **BOT_TOKEN** | Токен бота от @BotFather | ✅ Да |
| **MINI_APP_URL** | URL Mini App (например, `https://yourdomain.com/app`) | ✅ Да |
| **ADMIN_CHAT_ID** | Ваш Telegram User ID для уведомлений админа | ✅ Да |
| **ADMIN_WEBHOOK_SECRET** | Секрет для админского эндпоинта (смените!) | ✅ Да |
| **DATABASE_URL** | `sqlite+aiosqlite:///./data/uc_bot.db` (или PostgreSQL) | Нет (есть дефолт) |

### LiqPay (Карты UAH) — ✅ Готово к работе
| Переменная | Описание |
|------------|----------|
| LIQPAY_PUBLIC_KEY | Публичный ключ из личного кабинета LiqPay |
| LIQPAY_PRIVATE_KEY | Приватный ключ |
| LIQPAY_SANDBOX | `true` для тестов, `false` для продакшена |
| LIQPAY_WEBHOOK_URL | URL для колбэков (например, `https://domain.com/api/webhooks/liqpay`) |

### NOWPayments (Крипта/USDT) — ✅ Готово к работе
| Переменная | Описание |
|------------|----------|
| NOWPAYMENTS_API_KEY | API Key из кабинета NOWPayments |
| NOWPAYMENTS_IPN_SECRET | IPN Secret для верификации вебхуков |
| NOWPAYMENTS_SANDBOX | `true`/`false` |
| NOWPAYMENTS_WEBHOOK_URL | URL для IPN колбэков |

### Остальные провайдеры — 🔧 Заготовки (требуют реализации при получении ключей)
| Провайдер | Переменные | Статус |
|-----------|------------|--------|
| WayForPay | WAYFORPAY_MERCHANT_ACCOUNT, WAYFORPAY_MERCHANT_SECRET | Stub |
| Fondy | FONDY_MERCHANT_ID, FONDY_SECRET_KEY | Stub |
| Monobank | MONOBANK_API_TOKEN, MONOBANK_WEBHOOK_SECRET | Stub |
| CryptoCloud | CRYPTOCLOUD_API_KEY, CRYPTOCLOUD_SHOP_ID, CRYPTOCLOUD_WEBHOOK_SECRET | Stub |

### Автовыдача UC (будущее) — 🔧 Не реализовано
| Переменная | Описание |
|------------|----------|
| UC_SUPPLIER_API_URL | URL API поставщика UC |
| UC_SUPPLIER_API_KEY | API Key поставщика |
| UC_SUPPLIER_MERCHANT_ID | Merchant ID у поставщика |

---

## 📱 Mini App — Экраны и флоу

### 1. Каталог (`/app`)
- Карточки пакетов UC (60, 325, 660, 1800 UC) — цены из БД
- Карточка "Своё количество" — ввод от 60 до 10000 UC, цена показывается как "≈ X UAH" (пропорционально базовому пакету)
- Клик по карточке → экран оформления

### 2. Оформление заказа
- **PUBG ID** — валидация 5–12 цифр (фронт + бэк)
- **Промокод** — проверка через API, живой пересчёт суммы
- **Чаевые** — кнопки 0%/5%/10%/15% + свой ввод
- **Email** — опционально, для чека
- **Живая сумма** — базовая + чаевые − промокод = итого
- Кнопка "Выбрать метод оплаты" → модалка

### 3. Модалка способов оплаты
- 💳 **Карта (LiqPay)** — редирект на LiqPay checkout
- ₿ **Крипта (NOWPayments)** — редирект на инвойс NOWPayments
- Легко добавлять новые провайдеры

### 4. Статус заказа (`/order/{id}`)
- Поллинг `GET /api/orders/{id}` каждые 5 сек
- Таймлайн: `pending → paid → delivering → delivered`
- Кнопка "Оплатить сейчас" (если pending/failed)
- Кнопка "Скопировать ID заказа"
- Кнопка "Открыть в приложении" (возврат в Mini App)

---

## 🔌 API Endpoints

### Публичные
| Метод | Путь | Описание |
|-------|------|----------|
| GET | `/health` | Health check |
| GET | `/api/catalog` | Список активных товаров |
| POST | `/api/orders` | Создать заказ |
| GET | `/api/orders/{id}` | Статус заказа (для поллинга) |
| POST | `/api/orders/{id}/pay` | Создать платёж (`provider` в теле) |

### Вебхуки платежей
| Метод | Путь | Описание |
|-------|------|----------|
| POST | `/api/webhooks/liqpay` | Колбэк LiqPay |
| POST | `/api/webhooks/nowpayments` | IPN NOWPayments |
| POST | `/api/webhooks/wayforpay` | Колбэк WayForPay (stub) |
| POST | `/api/webhooks/fondy` | Колбэк Fondy (stub) |
| POST | `/api/webhooks/monobank` | Колбэк Monobank (stub) |
| POST | `/api/webhooks/cryptocloud` | Колбэк CryptoCloud (stub) |

### Админские (защищены заголовком `X-Admin-Secret`)
| Метод | Путь | Описание |
|-------|------|----------|
| POST | `/api/admin/orders/{id}/confirm-delivery` | Подтвердить выдачу UC админом |

---

## 💳 Платежные провайдеры — Как добавить новый

Архитектура **pluggable** — все провайдеры реализуют общий интерфейс:

```python
# backend/payments/__init__.py
class PaymentProviderBase(ABC):
    @abstractmethod
    async def create_payment(self, order_id, amount, description, return_url, webhook_url, metadata) -> PaymentResult:
        ...

    @abstractmethod
    async def verify_webhook(self, payload, headers) -> WebhookVerificationResult:
        ...
```

### Для подключения нового провайдера:

1. **Создайте файл** `backend/payments/newprovider.py` на основе `liqpay.py`
2. **Реализуйте два метода:**
   - `create_payment` — создаёт платёж у провайдера, возвращает `payment_url` и `payment_id`
   - `verify_webhook` — проверяет подпись колбэка, возвращает `order_id`, `status` (paid/failed/pending)
3. **Добавьте в фабрику** `get_provider()` в `__init__.py`
4. **Добавьте переменные в `.env.example`**
5. **Добавьте вебхук эндпоинт** в `main.py` (или используйте общий `/api/webhooks/{provider}`)

### Готовые реализации:

#### ✅ LiqPay (Карты UAH)
- Redirect flow: формирует `data` + `signature`, пользователь редиректится на LiqPay
- Webhook: проверяет подпись SHA1(private_key + data + private_key)
- Статусы: `success` → paid, `failure/reversed` → failed

#### ✅ NOWPayments (Крипта)
- Создаёт инвойс через API (`/v1/invoice`), возвращает `invoice_url`
- Webhook: проверяет HMAC-SHA512 (header `x-nowpayments-sig`)
- Валюта по умолчанию: USDT TRC20 (легко меняется)
- Статусы: `finished/confirmed` → paid, `failed/expired` → failed

### Заготовки (требуют ключей для доработки):
- **WayForPay** — см. `wayforpay.py`, документация: https://wiki.wayforpay.com/
- **Fondy** — см. `fondy.py`, документация: https://docs.fondy.eu/
- **Monobank** — см. `monobank.py`, документация: https://api.monobank.ua/docs/
- **CryptoCloud** — см. `cryptocloud.py`, документация: https://cryptocloud.plus/docs

---

## 📦 База данных — Модели

| Таблица | Назначение |
|---------|------------|
| `products` | Пакеты UC (uc_amount, price_uah, is_custom, min/max_uc) |
| `promo_codes` | Промокоды (процентная/фиксированная скидка, лимит использований) |
| `orders` | Заказы (pubg_id, quantity, tip, promo, total_amount, status, payment_*) |
| `payment_logs` | Лог всех событий платежей (для аудита) |
| `admin_action_logs` | Действия админа (подтверждение выдачи, отмена) |

**Смена SQLite → PostgreSQL:** измените `DATABASE_URL` в `.env` на `postgresql+asyncpg://user:pass@host/db` — код не меняется.

---

## 🤖 Бот — Команды

| Команда | Описание |
|---------|----------|
| `/start` | Приветствие + кнопка Web App "Открыть магазин UC" |
| `/help` | Инструкция по покупке + FAQ |

**Уведомления админа:** при статусе `paid` бот шлёт сообщение в `ADMIN_CHAT_ID` с кнопкой "✅ Подтвердить выдачу" (открывает админский эндпоинт).

---

## 🛠 Разработка

### Структура изменений

```bash
# Добавить новый пакет UC
# 1. В seed_db.py или через админку (потом)
# 2. Цены — ПЛЕЙСХОЛДЕРЫ, заменить на реальные!

# Добавить новый платёжный метод
# 1. backend/payments/newprovider.py
# 2. Зарегистрировать в __init__.py
# 3. Переменные в .env.example

# Сменить цвета бренда
# 1. miniapp/styles.css — переменные в :root (--accent-primary, --bg-primary и т.д.)
# 2. Заменить логотип в HTML
```

### Запуск без Docker (для разработки)

```bash
# Backend
cd backend
pip install -r ../requirements.txt
python -m uvicorn main:app --reload --port 8000

# Bot (в другом терминале)
cd bot
python -m bot.main

# Seed DB
python scripts/seed_db.py
```

---

## 🚢 Деплой в продакшн

### 1. Подготовьте сервер
- Docker + Docker Compose
- Домен с HTTPS (Let's Encrypt / Cloudflare)
- Публичный IP для вебхуков

### 2. Настройте .env
```env
BOT_TOKEN=prod_token
MINI_APP_URL=https://shop.yourdomain.com/app
ADMIN_CHAT_ID=123456789
ADMIN_WEBHOOK_SECRET=super-secret-change-me
DATABASE_URL=postgresql+asyncpg://user:pass@db:5432/ucbot
LIQPAY_PUBLIC_KEY=...
LIQPAY_PRIVATE_KEY=...
LIQPAY_SANDBOX=false
LIQPAY_WEBHOOK_URL=https://shop.yourdomain.com/api/webhooks/liqpay
NOWPAYMENTS_API_KEY=...
NOWPAYMENTS_IPN_SECRET=...
NOWPAYMENTS_SANDBOX=false
NOWPAYMENTS_WEBHOOK_URL=https://shop.yourdomain.com/api/webhooks/nowpayments
```

### 3. Настройте вебхуки в личных кабинетах
- **LiqPay:** `https://shop.yourdomain.com/api/webhooks/liqpay`
- **NOWPayments:** `https://shop.yourdomain.com/api/webhooks/nowpayments`

### 4. Запустите
```bash
docker-compose -f docker-compose.yml -f docker-compose.prod.yml up -d --build
```

> **Рекомендация:** используйте reverse proxy (nginx/traefik) перед контейнерами для SSL termination.

---

## ✅ Чек-лист перед запуском в продакшн

### Обязательно получить от заказчика:
- [ ] **BOT_TOKEN** — от @BotFather
- [ ] **Домен** — для Mini App и вебхуков (HTTPS обязателен для Telegram Web App)
- [ ] **Бренд/дизайн** — логотип, цвета, название (заменить нейтральные в `styles.css` и HTML)
- [ ] **Реальные цены UC** — заменить плейсхолдеры в БД (см. `seed_db.py` или админку)
- [ ] **Источник UC** — какой поставщик (Midasbuy, Codashop, собственный API) и его условия

### Платежи (выбрать минимум один):
- [ ] **LiqPay** — `PUBLIC_KEY`, `PRIVATE_KEY` (карты UAH, редирект)
- [ ] **NOWPayments** — `API_KEY`, `IPN_SECRET` (крипта/USDT)
- [ ] **WayForPay / Fondy / Monobank / CryptoCloud** — реализовать по заготовкам при получении ключей

### Админ:
- [ ] **ADMIN_CHAT_ID** — ваш Telegram User ID (узнать через @userinfobot)
- [ ] **ADMIN_WEBHOOK_SECRET** — сгенерировать надёжный секрет

### Автовыдача (опционально, позже):
- [ ] **UC_SUPPLIER_API_URL/KEY/MERCHANT_ID** — когда выберете поставщика с API
- [ ] Реализовать `UCDeliveryService.deliver_uc()` в `services.py`

---

## 🔧 Полезные команды

```bash
# Логи
docker-compose logs -f backend
docker-compose logs -f bot

# Рестарт
docker-compose restart backend

# Shell в контейнере
docker-compose exec backend bash

# Миграции (если добавились модели)
docker-compose exec backend python -c "from backend.database import init_db; import asyncio; asyncio.run(init_db())"

# Очистка БД (осторожно!)
docker-compose down -v
```

---

## 📝 Лицензия

MIT — свободное использование, модификация, распространение.

---

## 🤝 Поддержка

Если нашли баг или хотите предложить улучшение — создайте Issue.

**Важно:** Этот код — **каркас**. Он рабочий для разработки и тестирования с тестовыми ключами платежей.
Для продакшна **обязательно** замените все плейсхолдеры на реальные данные заказчика.