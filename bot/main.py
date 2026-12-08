import asyncio
import logging
import httpx
from aiogram import Bot, Dispatcher, F
from aiogram.filters import Command, CommandStart
from aiogram.types import (
    Message, InlineKeyboardMarkup, InlineKeyboardButton,
    WebAppInfo, CallbackQuery
)
from aiogram.enums import ParseMode
from aiogram.client.default import DefaultBotProperties
from aiogram.fsm.context import FSMContext
from aiogram.fsm.state import State, StatesGroup
from aiogram.fsm.storage.memory import MemoryStorage
from bot.config import bot_settings

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

# Initialize bot and dispatcher with FSM storage
storage = MemoryStorage()
bot = Bot(
    token=bot_settings.BOT_TOKEN,
    default=DefaultBotProperties(parse_mode=ParseMode.HTML)
)
dp = Dispatcher(storage=storage)

# HTTP client for API calls
http_client = httpx.AsyncClient(timeout=10.0)


# ============ FSM States ============

class OrderFSM(StatesGroup):
    """FSM for order creation via bot (4-step flow)."""
    selecting_package = State()       # Step 1: Choose package or custom UC
    entering_custom_uc = State()      # Step 1b: Enter custom UC amount
    waiting_pubg_id = State()         # Step 2: Enter PUBG ID
    confirming_data = State()         # Step 3: Verify data
    selecting_payment = State()       # Step 4: Choose payment method
    confirming_payment = State()      # Step 4b: Confirm and get payment link


class AdminFSM(StatesGroup):
    """FSM for admin actions."""
    confirming_delivery = State()
    entering_tracking = State()


class ReferralFSM(StatesGroup):
    """FSM for referral actions."""
    viewing_stats = State()


# ============ Keyboards ============

def get_web_app_keyboard() -> InlineKeyboardMarkup:
    """Create main menu keyboard with color-coded buttons."""
    if not bot_settings.MINI_APP_URL:
        logger.warning("MINI_APP_URL not configured")
        return InlineKeyboardMarkup(inline_keyboard=[
            [InlineKeyboardButton(text="⚙️ Настроить Mini App URL", callback_data="config_needed")]
        ])

    return InlineKeyboardMarkup(inline_keyboard=[
        # Row 1: 🛒 Открыть магазин UC (WebApp - Green)
        [InlineKeyboardButton(
            text="🛒 Открыть магазин UC",
            web_app=WebAppInfo(url=bot_settings.MINI_APP_URL)
        )],
        # Row 2: 📲 Заказать через бота (Callback - Purple)
        [InlineKeyboardButton(
            text="📲 Заказать через бота",
            callback_data="buy_via_bot"
        )],
        # Row 3: 📋 Мои заказы | 💬 Поддержка (Blue + Support URL)
        [
            InlineKeyboardButton(text="📋 Мои заказы", callback_data="my_orders"),
            InlineKeyboardButton(text="💬 Поддержка", url="https://t.me/vendetta_shop_manager")
        ],
        # Row 4: 👥 Реферальная программа | 📖 Помощь
        [
            InlineKeyboardButton(text="👥 Реферальная программа", callback_data="referral_stats"),
            InlineKeyboardButton(text="📖 Помощь", callback_data="show_help")
        ],
    ])


def get_back_to_menu_keyboard() -> InlineKeyboardMarkup:
    """Simple back to menu keyboard."""
    return InlineKeyboardMarkup(inline_keyboard=[
        [InlineKeyboardButton(text="🔙 В главное меню", callback_data="back_to_menu")]
    ])


def get_cancel_keyboard() -> InlineKeyboardMarkup:
    """Cancel keyboard for FSM."""
    return InlineKeyboardMarkup(inline_keyboard=[
        [InlineKeyboardButton(text="❌ Отменить", callback_data="cancel_order")]
    ])


async def get_package_selection_keyboard() -> InlineKeyboardMarkup:
    """Create inline keyboard with package grid from catalog."""
    base_url = bot_settings.MINI_APP_URL.replace('/app', '')
    try:
        response = await http_client.get(f"{base_url}/api/catalog")
        if response.is_success:
            products = response.json()
    except Exception as e:
        logger.error(f"Failed to load catalog for keyboard: {e}")
        products = []

    # Build package grid (2 columns)
    rows = []
    row = []
    for i, product in enumerate(products):
        if product.get("is_custom"):
            continue
        uc = product.get("uc_amount", 0)
        price = product.get("price_uah", 0)
        bonus = ""
        if uc >= 660:
            bonus_text = {
                325: "+25", 660: "+60", 1800: "+300",
                3850: "+850", 8100: "+2100",
                16200: "+4200", 24300: "+6300",
                32400: "+8400", 40500: "+10500", 81000: "+21000"
            }.get(uc, "")
            if bonus_text:
                bonus = f" {bonus_text}"

        btn_text = f"{uc} UC{bonus} — {price:.0f} ₴"
        row.append(InlineKeyboardButton(
            text=btn_text,
            callback_data=f"pkg_{product['id']}"
        ))

        if len(row) == 2 or i == len([p for p in products if not p.get("is_custom")]) - 1:
            rows.append(row)
            row = []

    # Add custom UC button
    rows.append([InlineKeyboardButton(
        text="✏️ Своё количество (325–81000 UC)",
        callback_data="pkg_custom"
    )])

    rows.append([InlineKeyboardButton(text="❌ Отменить", callback_data="cancel_order")])

    return InlineKeyboardMarkup(inline_keyboard=rows)


async def get_payment_methods_keyboard() -> InlineKeyboardMarkup:
    """Create keyboard with available Ukrainian payment methods + USDT crypto."""
    base_url = bot_settings.MINI_APP_URL.replace('/app', '')
    rows = []

    # Check which providers are configured
    try:
        from backend.config import settings

        # Ukrainian card payments (LiqPay)
        if settings.LIQPAY_PUBLIC_KEY and settings.LIQPAY_PRIVATE_KEY:
            rows.append([InlineKeyboardButton(
                text="💳 Карта Украины (Visa/Mastercard) — LiqPay",
                callback_data="pay_liqpay"
            )])

        # Ukrainian bank payments (Monobank)
        if settings.MONOBANK_API_TOKEN:
            rows.append([InlineKeyboardButton(
                text="🏦 Монобанк / Приват24",
                callback_data="pay_monobank"
            )])

        # Crypto USDT (NOWPayments)
        if settings.NOWPAYMENTS_API_KEY and settings.NOWPAYMENTS_IPN_SECRET:
            rows.append([InlineKeyboardButton(
                text="💎 USDT (TRC20/ERC20) — NOWPayments",
                callback_data="pay_nowpayments"
            )])

        # Crypto USDT (CryptoCloud)
        if settings.CRYPTOCLOUD_API_KEY and settings.CRYPTOCLOUD_SHOP_ID:
            rows.append([InlineKeyboardButton(
                text="💎 USDT — CryptoCloud",
                callback_data="pay_cryptocloud"
            )])

        # WayForPay - only if explicitly configured (shown at the end)
        if settings.WAYFORPAY_MERCHANT_ACCOUNT and settings.WAYFORPAY_MERCHANT_SECRET:
            rows.append([InlineKeyboardButton(
                text="💳 WayForPay (Card/Crypto)",
                callback_data="pay_wayforpay"
            )])

        # Fondy - only if explicitly configured
        if settings.FONDY_MERCHANT_ID and settings.FONDY_SECRET_KEY:
            rows.append([InlineKeyboardButton(
                text="💳 Fondy (Card/Crypto)",
                callback_data="pay_fondy"
            )])
    except Exception as e:
        logger.error(f"Error checking payment providers: {e}")
        pass

    # Fallback if none configured (show what would be available when configured)
    if not rows:
        rows = [
            [InlineKeyboardButton(text="💳 Карта Украины (LiqPay) — настройте ключи", callback_data="pay_liqpay")],
            [InlineKeyboardButton(text="🏦 Монобанк / Приват24 — настройте токен", callback_data="pay_monobank")],
            [InlineKeyboardButton(text="💎 USDT (NOWPayments) — настройте ключи", callback_data="pay_nowpayments")],
            [InlineKeyboardButton(text="💎 USDT (CryptoCloud) — настройте ключи", callback_data="pay_cryptocloud")],
        ]

    rows.append([InlineKeyboardButton(text="⬅️ Назад к проверке", callback_data="back_to_confirm")])
    return InlineKeyboardMarkup(inline_keyboard=rows)


def get_verification_keyboard() -> InlineKeyboardMarkup:
    """Keyboard for data verification step."""
    return InlineKeyboardMarkup(inline_keyboard=[
        [InlineKeyboardButton(text="✅ Подтвердить", callback_data="confirm_data_yes")],
        [InlineKeyboardButton(text="🔄 Изменить PUBG ID", callback_data="confirm_change_pubg")],
        [InlineKeyboardButton(text="🔄 Изменить пакет", callback_data="confirm_change_pkg")],
        [InlineKeyboardButton(text="❌ Отменить", callback_data="cancel_order")],
    ])


def get_payment_confirmation_keyboard(payment_url: str, order_id: int) -> InlineKeyboardMarkup:
    """Keyboard with payment WebApp button."""
    return InlineKeyboardMarkup(inline_keyboard=[
        [InlineKeyboardButton(
            text="💳 Перейти к оплате",
            web_app=WebAppInfo(url=payment_url)
        )],
        [InlineKeyboardButton(text="⬅️ Изменить способ оплаты", callback_data="back_to_payment")],
        [InlineKeyboardButton(text="❌ Отменить заказ", callback_data="cancel_order")],
    ])


# ============ Handlers ============

@dp.message(CommandStart())
async def cmd_start(message: Message):
    """Handle /start command with referral support."""
    # Extract referrer from deep link parameter
    referrer_id = None
    if message.text and len(message.text.split()) > 1:
        param = message.text.split()[1]
        if param.startswith("ref_"):
            try:
                referrer_id = int(param[4:])
            except ValueError:
                pass

    # Create or update user in backend
    user_data = {
        "id": message.from_user.id,
        "username": message.from_user.username,
        "first_name": message.from_user.first_name,
        "last_name": message.from_user.last_name,
        "language_code": message.from_user.language_code,
    }
    if referrer_id and referrer_id != message.from_user.id:
        user_data["referrer_id"] = referrer_id

    try:
        base_url = bot_settings.MINI_APP_URL.replace('/app', '')
        await http_client.post(
            f"{base_url}/api/users/upsert",
            json=user_data,
            headers={"X-Admin-Secret": bot_settings.ADMIN_WEBHOOK_SECRET}
        )
    except Exception as e:
        logger.warning(f"Failed to sync user: {e}")

    welcome_text = (
        "🎮 <b>VENDETTA UC SHOP</b>\n\n"
        "💎 Покупка UC в PUBG Mobile — быстро, безопасно, выгодно.\n"
        "⚡ Выдача вручную через Midasbuy за 5–30 минут.\n"
        "🇺🇦 Оплата картами Украины и криптовалютой.\n\n"
        "━━━━━━━━━━━━━━━━━━━━━━\n"
        "<b>Что умеет этот бот:</b>\n"
        "• 🛒 Магазин UC через Mini App\n"
        "• 📲 Заказ прямо в боте\n"
        "• 📋 История заказов и статусы\n"
        "• 👥 Реферальная программа (50 UC за друга)\n"
        "• 💬 Поддержка 24/7\n\n"
        "📩 Поддержка: @vendetta_shop_manager"
    )

    await message.answer(
        welcome_text,
        reply_markup=get_web_app_keyboard()
    )


@dp.message(Command("help"))
async def cmd_help(message: Message):
    """Handle /help command."""
    help_text = (
        "📖 <b>ПОМОЩЬ</b>\n\n"
        "<b>Как купить UC:</b>\n"
        "1. Нажмите «Открыть магазин UC» (Mini App) или «Заказать через бота».\n"
        "2. Выберите пакет или введите своё количество (от 325 UC).\n"
        "3. Введите ваш PUBG ID (5–12 цифр).\n"
        "4. Проверьте данные и подтвердите.\n"
        "5. Выберите способ оплаты (карты Украины / USDT).\n"
        "6. Оплатите заказ.\n"
        "7. UC зачислятся на счёт вручную администратором (обычно 5–30 минут).\n\n"
        "<b>Частые вопросы:</b>\n"
        "• <b>PUBG ID</b> — ваш игровой ID (находится в профиле игры).\n"
        "• <b>Промокод</b> — введите его на этапе оформления заказа.\n"
        "• <b>Чаевые</b> — опционально, за сервис (по умолчанию 0%).\n"
        "• <b>Статус заказа</b> — отслеживайте в разделе «Мои заказы».\n\n"
        "<b>Реферальная программа:</b>\n"
        "• Приглашайте друзей по вашей ссылке.\n"
        "• Получайте бонусы за их заказы.\n"
        "• Ссылку можно получить в разделе «Реферальная программа».\n\n"
        "❓ Остались вопросы? Напишите в поддержку."
    )
    await message.answer(help_text, reply_markup=get_back_to_menu_keyboard())


@dp.callback_query(F.data == "show_help")
async def callback_show_help(callback: CallbackQuery):
    """Handle 'Help' button callback."""
    await callback.answer()
    help_text = (
        "📖 <b>ПОМОЩЬ</b>\n\n"
        "<b>Как купить UC:</b>\n"
        "1. Нажмите «Открыть магазин UC» (Mini App) или «Заказать через бота».\n"
        "2. Выберите пакет или введите своё количество (от 325 UC).\n"
        "3. Введите ваш PUBG ID (5–12 цифр).\n"
        "4. Проверьте данные и подтвердите.\n"
        "5. Выберите способ оплаты (карты Украины / USDT).\n"
        "6. Оплатите заказ.\n"
        "7. UC зачислятся на счёт вручную администратором (обычно 5–30 минут).\n\n"
        "<b>Частые вопросы:</b>\n"
        "• <b>PUBG ID</b> — ваш игровой ID (находится в профиле игры).\n"
        "• <b>Промокод</b> — введите его на этапе оформления заказа.\n"
        "• <b>Чаевые</b> — опционально, за сервис (по умолчанию 0%).\n"
        "• <b>Статус заказа</b> — отслеживайте в разделе «Мои заказы».\n\n"
        "<b>Реферальная программа:</b>\n"
        "• Приглашайте друзей по вашей ссылке.\n"
        "• Получайте бонусы за их заказы.\n"
        "• Ссылку можно получить в разделе «Реферальная программа».\n\n"
        "❓ Остались вопросы? Напишите в поддержку."
    )
    await callback.message.edit_text(help_text, reply_markup=get_back_to_menu_keyboard())


@dp.callback_query(F.data == "my_orders")
async def callback_my_orders(callback: CallbackQuery):
    """Handle 'My Orders' button - fetch user's orders from API."""
    await callback.answer("Загружаю ваши заказы...")

    user_id = callback.from_user.id
    base_url = bot_settings.MINI_APP_URL.replace('/app', '')

    try:
        # Remove X-Admin-Secret header - not needed for user orders
        response = await http_client.get(
            f"{base_url}/api/orders/user/{user_id}"
        )

        if response.status_code == 404:
            await callback.message.edit_text(
                "📋 <b>Мои заказы</b>\n\n"
                "У вас пока нет заказов.\n"
                "Нажмите кнопку ниже, чтобы сделать первый заказ!",
                reply_markup=InlineKeyboardMarkup(inline_keyboard=[
                    [InlineKeyboardButton(
                        text="🛒 Открыть магазин",
                        web_app=WebAppInfo(url=bot_settings.MINI_APP_URL)
                    )]
                ])
            )
            return

        if not response.is_success:
            raise Exception(f"API error: {response.status_code}")

        orders = response.json()

        if not orders:
            await callback.message.edit_text(
                "📋 <b>Мои заказы</b>\n\n"
                "У вас пока нет заказов.\n"
                "Нажмите кнопку ниже, чтобы сделать первый заказ!",
                reply_markup=InlineKeyboardMarkup(inline_keyboard=[
                    [InlineKeyboardButton(
                        text="🛒 Открыть магазин",
                        web_app=WebAppInfo(url=bot_settings.MINI_APP_URL)
                    )]
                ])
            )
            return

        # Build orders list
        text = "📋 <b>Мои заказы</b>\n\n"
        keyboard_rows = []

        for order in orders[:10]:  # Limit to 10 recent orders
            status_emoji = {
                'pending': '⏳',
                'paid': '✅',
                'delivering': '🚀',
                'delivered': '🎉',
                'failed': '❌',
                'cancelled': '🚫'
            }.get(order['status'], '❓')

            text += (
                f"{status_emoji} <b>Заказ #{order['id']}</b>\n"
                f"   💎 {order['quantity']} UC | 💰 {order['total_amount']:.2f} UAH\n"
                f"   📱 PUBG ID: <code>{order['pubg_id']}</code>\n"
                f"   📊 Статус: {status_emoji} {order['status']}\n\n"
            )

            keyboard_rows.append([
                InlineKeyboardButton(
                    text=f"#{order['id']} — {order['status']}",
                    web_app=WebAppInfo(url=f"{bot_settings.MINI_APP_URL}/order/{order['id']}")
                )
            ])

        # Add back button
        keyboard_rows.append([
            InlineKeyboardButton(text="🔙 Назад в меню", callback_data="back_to_menu")
        ])

        await callback.message.edit_text(
            text,
            reply_markup=InlineKeyboardMarkup(inline_keyboard=keyboard_rows)
        )

    except Exception as e:
        logger.error(f"Failed to fetch user orders: {e}")
        await callback.answer("❌ Ошибка загрузки заказов", show_alert=True)


@dp.callback_query(F.data == "back_to_menu")
async def callback_back_to_menu(callback: CallbackQuery, state: FSMContext):
    """Return to main menu."""
    await state.clear()
    welcome_text = (
        "🎮 <b>VENDETTA UC SHOP</b>\n\n"
        "💎 Покупка UC в PUBG Mobile — быстро, безопасно, выгодно.\n"
        "⚡ Выдача вручную через Midasbuy за 5–30 минут.\n"
        "🇺🇦 Оплата картами Украины и криптовалютой.\n\n"
        "━━━━━━━━━━━━━━━━━━━━━━\n"
        "<b>Что умеет этот бот:</b>\n"
        "• 🛒 Магазин UC через Mini App\n"
        "• 📲 Заказ прямо в боте\n"
        "• 📋 История заказов и статусы\n"
        "• 👥 Реферальная программа (50 UC за друга)\n"
        "• 💬 Поддержка 24/7\n\n"
        "📩 Поддержка: @vendetta_shop_manager"
    )
    await callback.message.edit_text(welcome_text, reply_markup=get_web_app_keyboard())


@dp.callback_query(F.data == "config_needed")
async def callback_config_needed(callback: CallbackQuery):
    """Handle config needed button."""
    await callback.answer(
        "⚙️ Mini App URL не настроен. Обратитесь к администратору.",
        show_alert=True
    )


# ============ FSM Handlers for Order Creation (Bot fallback) ============

@dp.callback_query(F.data == "buy_via_bot")
async def callback_buy_via_bot(callback: CallbackQuery, state: FSMContext):
    """Start order creation via bot - Step 1: Package Selection."""
    await callback.answer()
    keyboard = await get_package_selection_keyboard()
    await callback.message.edit_text(
        "📦 <b>Шаг 1 из 4: Выбор пакета UC</b>\n\n"
        "Выберите готовый пакет или укажите своё количество:",
        reply_markup=keyboard
    )
    await state.set_state(OrderFSM.selecting_package)


@dp.callback_query(OrderFSM.selecting_package, F.data.startswith("pkg_"))
async def callback_select_package(callback: CallbackQuery, state: FSMContext):
    """Handle package selection."""
    await callback.answer()
    pkg_data = callback.data.replace("pkg_", "")

    if pkg_data == "custom":
        await callback.message.edit_text(
            "✏️ <b>Своё количество UC</b>\n\n"
            "Введите нужное количество UC (от 325 до 81000):\n\n"
            "<i>Шаг: 25 UC. Цена рассчитывается пропорционально.</i>",
            reply_markup=get_cancel_keyboard()
        )
        await state.set_state(OrderFSM.entering_custom_uc)
        return

    # Regular package selected
    product_id = int(pkg_data)
    await state.update_data(product_id=product_id, is_custom=False, custom_quantity=None)

    # Fetch product details for display
    base_url = bot_settings.MINI_APP_URL.replace('/app', '')
    try:
        response = await http_client.get(f"{base_url}/api/catalog")
        products = response.json() if response.is_success else []
        product = next((p for p in products if p['id'] == product_id), None)
    except Exception:
        product = None

    if product:
        pkg_name = f"{product['uc_amount']} UC — {product['price_uah']:.0f} ₴"
        await state.update_data(pkg_name=pkg_name, pkg_price=product['price_uah'])
    else:
        pkg_name = f"Пакет #{product_id}"
        await state.update_data(pkg_name=pkg_name, pkg_price=0)

    await callback.message.edit_text(
        f"✅ Выбран: <b>{pkg_name}</b>\n\n"
        "📱 <b>Шаг 2 из 4: Введите PUBG ID</b>\n\n"
        "PUBG ID должен содержать только цифры (5–12 символов).\n"
        "<i>Ваш PUBG ID можно найти в профиле игры</i>",
        reply_markup=get_cancel_keyboard()
    )
    await state.set_state(OrderFSM.waiting_pubg_id)


@dp.message(OrderFSM.entering_custom_uc, F.text)
async def process_custom_uc(message: Message, state: FSMContext):
    """Process custom UC amount input."""
    try:
        quantity = int(message.text.strip())
        if quantity < 325 or quantity > 81000:
            raise ValueError()
        if quantity % 25 != 0:
            await message.answer(
                "❌ <b>Неверное количество</b>\n\n"
                "Количество UC должно быть кратно 25.\n"
                "Попробуйте снова (например: 325, 650, 1000, 5000):",
                reply_markup=get_cancel_keyboard()
            )
            return
    except ValueError:
        await message.answer(
            "❌ <b>Неверное количество</b>\n\n"
            "Введите число от 325 до 81000 (кратное 25):",
            reply_markup=get_cancel_keyboard()
        )
        return

    # Calculate price proportionally (based on 8100 UC base)
    base_uc = 8100
    base_price = 4600.00  # 8100 UC price
    price = round((base_price / base_uc) * quantity, 2)

    pkg_name = f"{quantity} UC — {price:.2f} ₴"

    await state.update_data(
        product_id=7,  # Custom package ID (will be found by is_custom)
        is_custom=True,
        custom_quantity=quantity,
        pkg_name=pkg_name,
        pkg_price=price
    )

    await message.answer(
        f"✅ Установлено: <b>{quantity} UC</b> ≈ <b>{price:.2f} ₴</b>\n\n"
        "📱 <b>Шаг 2 из 4: Введите PUBG ID</b>\n\n"
        "PUBG ID должен содержать только цифры (5–12 символов).\n"
        "<i>Ваш PUBG ID можно найти в профиле игры</i>",
        reply_markup=get_cancel_keyboard()
    )
    await state.set_state(OrderFSM.waiting_pubg_id)


@dp.message(OrderFSM.waiting_pubg_id, F.text)
async def process_pubg_id(message: Message, state: FSMContext):
    """Process PUBG ID input - Step 2."""
    pubg_id = message.text.strip()

    if not pubg_id.isdigit() or len(pubg_id) < 5 or len(pubg_id) > 12:
        await message.answer(
            "❌ <b>Неверный PUBG ID</b>\n\n"
            "PUBG ID должен содержать только цифры (5–12 символов).\n"
            "Попробуйте снова:",
            reply_markup=get_cancel_keyboard()
        )
        return

    await state.update_data(pubg_id=pubg_id)

    data = await state.get_data()
    pkg_name = data.get("pkg_name", "Пакет UC")
    pkg_price = data.get("pkg_price", 0)

    await message.answer(
        f"🔍 <b>Шаг 3 из 4: Проверка данных</b>\n\n"
        f"📦 Пакет: <b>{pkg_name}</b>\n"
        f"📱 PUBG ID: <code>{pubg_id}</code>\n"
        f"💰 Сумма: <b>{pkg_price:.2f} ₴</b>\n\n"
        "<b>Всё верно?</b>",
        reply_markup=get_verification_keyboard()
    )
    await state.set_state(OrderFSM.confirming_data)


@dp.callback_query(OrderFSM.confirming_data, F.data == "confirm_data_yes")
async def callback_confirm_data(callback: CallbackQuery, state: FSMContext):
    """Confirm data and proceed to payment selection - Step 4."""
    await callback.answer()
    keyboard = await get_payment_methods_keyboard()
    await callback.message.edit_text(
        "💳 <b>Шаг 4 из 4: Способ оплаты</b>\n\n"
        "Выберите удобный способ оплаты:\n\n"
        "<i>Доступны только украинские карты и USDT</i>",
        reply_markup=keyboard
    )
    await state.set_state(OrderFSM.selecting_payment)


@dp.callback_query(OrderFSM.confirming_data, F.data == "confirm_change_pubg")
async def callback_change_pubg(callback: CallbackQuery, state: FSMContext):
    """Go back to PUBG ID input."""
    await callback.answer()
    await callback.message.edit_text(
        "📱 <b>Шаг 2 из 4: Введите PUBG ID</b>\n\n"
        "PUBG ID должен содержать только цифры (5–12 символов).\n"
        "<i>Ваш PUBG ID можно найти в профиле игры</i>",
        reply_markup=get_cancel_keyboard()
    )
    await state.set_state(OrderFSM.waiting_pubg_id)


@dp.callback_query(OrderFSM.confirming_data, F.data == "confirm_change_pkg")
async def callback_change_pkg(callback: CallbackQuery, state: FSMContext):
    """Go back to package selection."""
    await callback.answer()
    keyboard = await get_package_selection_keyboard()
    await callback.message.edit_text(
        "📦 <b>Шаг 1 из 4: Выбор пакета UC</b>\n\n"
        "Выберите готовый пакет или укажите своё количество:",
        reply_markup=keyboard
    )
    await state.set_state(OrderFSM.selecting_package)


@dp.callback_query(OrderFSM.selecting_payment, F.data.startswith("pay_"))
async def callback_select_payment(callback: CallbackQuery, state: FSMContext):
    """Handle payment method selection."""
    provider_map = {
        "pay_liqpay": ("liqpay", "💳 Карта Украины (LiqPay)"),
        "pay_monobank": ("monobank", "🏦 Монобанк / Приват24"),
        "pay_nowpayments": ("nowpayments", "💎 USDT — NOWPayments"),
        "pay_cryptocloud": ("cryptocloud", "💎 USDT — CryptoCloud"),
        "pay_wayforpay": ("wayforpay", "💳 WayForPay"),
        "pay_fondy": ("fondy", "💳 Fondy"),
    }

    provider, method_name = provider_map.get(callback.data, (None, None))
    if not provider:
        await callback.answer("❌ Неизвестный способ оплаты", show_alert=True)
        return

    await callback.answer()
    await state.update_data(provider=provider)

    data = await state.get_data()
    pubg_id = data.get("pubg_id")
    pkg_name = data.get("pkg_name")
    pkg_price = data.get("pkg_price")

    await callback.message.edit_text(
        f"📋 <b>Подтверждение заказа</b>\n\n"
        f"📦 Пакет: <b>{pkg_name}</b>\n"
        f"📱 PUBG ID: <code>{pubg_id}</code>\n"
        f"💰 Сумма: <b>{pkg_price:.2f} ₴</b>\n"
        f"💳 Способ: {method_name}\n\n"
        "Нажмите кнопку ниже для оплаты:",
        reply_markup=InlineKeyboardMarkup(inline_keyboard=[
            [InlineKeyboardButton(
                text="💳 Создать платеж",
                callback_data=f"create_payment_{provider}"
            )],
            [InlineKeyboardButton(text="⬅️ Назад", callback_data="back_to_payment")],
        ])
    )
    await state.set_state(OrderFSM.confirming_payment)


@dp.callback_query(F.data == "back_to_payment")
async def back_to_payment(callback: CallbackQuery, state: FSMContext):
    """Go back to payment methods selection."""
    await callback.answer()
    keyboard = await get_payment_methods_keyboard()
    await callback.message.edit_text(
        "💳 <b>Шаг 4 из 4: Способ оплаты</b>\n\n"
        "Выберите удобный способ оплаты:\n\n"
        "<i>Доступны только украинские карты и USDT</i>",
        reply_markup=keyboard
    )
    await state.set_state(OrderFSM.selecting_payment)


@dp.callback_query(F.data == "back_to_confirm")
async def back_to_confirm(callback: CallbackQuery, state: FSMContext):
    """Go back to data verification."""
    await callback.answer()
    data = await state.get_data()
    pubg_id = data.get("pubg_id")
    pkg_name = data.get("pkg_name", "Пакет UC")
    pkg_price = data.get("pkg_price", 0)

    await callback.message.edit_text(
        f"🔍 <b>Шаг 3 из 4: Проверка данных</b>\n\n"
        f"📦 Пакет: <b>{pkg_name}</b>\n"
        f"📱 PUBG ID: <code>{pubg_id}</code>\n"
        f"💰 Сумма: <b>{pkg_price:.2f} ₴</b>\n\n"
        "<b>Всё верно?</b>",
        reply_markup=get_verification_keyboard()
    )
    await state.set_state(OrderFSM.confirming_data)


@dp.callback_query(OrderFSM.confirming_payment, F.data.startswith("create_payment_"))
async def callback_create_payment(callback: CallbackQuery, state: FSMContext):
    """Create order and payment link."""
    provider = callback.data.replace("create_payment_", "")
    data = await state.get_data()

    pubg_id = data.get("pubg_id")
    product_id = data.get("product_id")
    is_custom = data.get("is_custom", False)
    custom_quantity = data.get("custom_quantity")
    pkg_price = data.get("pkg_price", 0)

    # Create order via API
    base_url = bot_settings.MINI_APP_URL.replace('/app', '')
    try:
        order_payload = {
            "product_id": product_id,
            "pubg_id": pubg_id,
            "quantity": custom_quantity if is_custom else None,
            "tip": 0,
            "promo_code": None,
            "email": None,
            "user_id": callback.from_user.id,
        }
        if is_custom:
            order_payload["items"] = [{
                "product_id": product_id,
                "quantity": custom_quantity
            }]

        response = await http_client.post(
            f"{base_url}/api/orders",
            json=order_payload,
            headers={"X-Admin-Secret": bot_settings.ADMIN_WEBHOOK_SECRET}
        )

        if not response.is_success:
            error = response.json().get("detail", "Unknown error")
            await callback.message.edit_text(
                f"❌ <b>Ошибка создания заказа</b>\n\n{error}",
                reply_markup=get_back_to_menu_keyboard()
            )
            await state.clear()
            return

        order = response.json()
        order_id = order["id"]

        # Create payment
        pay_response = await http_client.post(
            f"{base_url}/api/orders/{order_id}/pay",
            json={"provider": provider},
            headers={"X-Admin-Secret": bot_settings.ADMIN_WEBHOOK_SECRET}
        )

        if not pay_response.is_success:
            error = pay_response.json().get("detail", "Payment provider not available")
            await callback.message.edit_text(
                f"❌ <b>Ошибка оплаты</b>\n\n{error}",
                reply_markup=InlineKeyboardMarkup(inline_keyboard=[
                    [InlineKeyboardButton(text="🔄 Попробовать другой способ", callback_data="back_to_payment")],
                    [InlineKeyboardButton(text="🔙 В меню", callback_data="back_to_menu")]
                ])
            )
            return

        payment = pay_response.json()
        payment_url = payment["payment_url"]

        await callback.message.edit_text(
            f"✅ <b>Заказ #{order_id} создан!</b>\n\n"
            f"📦 Пакет: {data.get('pkg_name')}\n"
            f"📱 PUBG ID: <code>{pubg_id}</code>\n"
            f"💰 Сумма: <b>{order['total_amount']:.2f} ₴</b>\n\n"
            "Нажмите кнопку ниже для оплаты:",
            reply_markup=get_payment_confirmation_keyboard(payment_url, order_id)
        )

        await state.clear()

    except Exception as e:
        logger.error(f"Order creation failed: {e}")
        await callback.message.edit_text(
            "❌ <b>Произошла ошибка</b>\n\nПопробуйте позже или обратитесь в поддержку.",
            reply_markup=get_back_to_menu_keyboard()
        )
        await state.clear()


@dp.callback_query(F.data == "cancel_order")
async def cancel_order(callback: CallbackQuery, state: FSMContext):
    """Cancel order creation."""
    await callback.answer()
    await state.clear()
    await callback.message.edit_text(
        "❌ <b>Заказ отменён</b>\n\nВозвращаю в главное меню...",
        reply_markup=get_web_app_keyboard()
    )


# ============ Referral Handlers ============

@dp.callback_query(F.data == "referral_stats")
async def callback_referral_stats(callback: CallbackQuery, state: FSMContext):
    """Show referral statistics."""
    await callback.answer()
    user_id = callback.from_user.id
    base_url = bot_settings.MINI_APP_URL.replace('/app', '')

    try:
        response = await http_client.get(
            f"{base_url}/api/users/{user_id}"
        )

        if not response.is_success:
            await callback.answer("❌ Ошибка загрузки", show_alert=True)
            return

        user = response.json()
        # Deep link format for Telegram Mini App
        bot_username = "vendetta_uc_bot"
        referral_link = f"https://t.me/{bot_username}?startapp=ref_{user_id}"

        # Get referral stats from orders
        orders_response = await http_client.get(
            f"{base_url}/api/orders/user/{user_id}"
        )

        referral_count = 0
        referral_earnings = 0
        if orders_response.is_success:
            orders = orders_response.json()
            referral_count = len([o for o in orders if o.get("status") == "delivered"])
            referral_earnings = sum(o.get("profit_amount", 0) or 0 for o in orders)

        text = (
            f"👥 <b>Реферальная программа</b>\n\n"
            f"🔗 <b>Ваша ссылка:</b>\n"
            f"<code>{referral_link}</code>\n\n"
            f"📊 <b>Статистика:</b>\n"
            f"• Приглашено: {referral_count}\n"
            f"• Заработано: {referral_earnings:.2f} ₴\n\n"
            f"<i>Приглашайте друзей и получайте бонусы за их заказы!</i>"
        )

        await callback.message.edit_text(
            text,
            reply_markup=InlineKeyboardMarkup(inline_keyboard=[
                [InlineKeyboardButton(text="📋 Скопировать ссылку", callback_data=f"copy_ref_{user_id}")],
                [InlineKeyboardButton(text="🔙 Назад", callback_data="back_to_menu")]
            ])
        )

    except Exception as e:
        logger.error(f"Failed to load referral stats: {e}")
        await callback.answer("❌ Ошибка загрузки", show_alert=True)


@dp.callback_query(F.data.startswith("copy_ref_"))
async def callback_copy_ref(callback: CallbackQuery):
    """Copy referral link (show it for manual copy)."""
    user_id = int(callback.data.replace("copy_ref_", ""))
    bot_username = "vendetta_uc_bot"
    referral_link = f"https://t.me/{bot_username}?startapp=ref_{user_id}"

    await callback.answer(
        f"Ссылка: {referral_link}\n\nНажмите и удерживайте для копирования",
        show_alert=True
    )


# ============ Admin Handlers ============

@dp.callback_query(F.data.startswith("admin_confirm_"))
async def callback_admin_confirm(callback: CallbackQuery, state: FSMContext):
    """Admin confirms delivery."""
    if str(callback.from_user.id) != bot_settings.ADMIN_CHAT_ID:
        await callback.answer("❌ Только администратор", show_alert=True)
        return

    order_id = int(callback.data.replace("admin_confirm_", ""))

    await callback.message.edit_text(
        f"⚡ <b>Подтверждение выдачи заказа #{order_id}</b>\n\n"
        "Вы уверены, что UC зачислены на счёт пользователя?",
        reply_markup=InlineKeyboardMarkup(inline_keyboard=[
            [InlineKeyboardButton(text="✅ Да, UC зачислены", callback_data=f"admin_confirm_yes_{order_id}")],
            [InlineKeyboardButton(text="❌ Нет, отмена", callback_data="admin_confirm_no")]
        ])
    )
    await state.set_state(AdminFSM.confirming_delivery)
    await state.update_data(order_id=order_id)


@dp.callback_query(AdminFSM.confirming_delivery, F.data.startswith("admin_confirm_yes_"))
async def callback_admin_confirm_yes(callback: CallbackQuery, state: FSMContext):
    """Confirm delivery - call API."""
    order_id = int(callback.data.replace("admin_confirm_yes_", ""))
    base_url = bot_settings.MINI_APP_URL.replace('/app', '')

    try:
        response = await http_client.post(
            f"{base_url}/api/admin/orders/{order_id}/confirm-delivery",
            json={"admin_id": str(callback.from_user.id)},
            headers={"X-Admin-Secret": bot_settings.ADMIN_WEBHOOK_SECRET}
        )

        if response.is_success:
            await callback.message.edit_text(
                f"✅ <b>Выдача подтверждена для заказа #{order_id}</b>\n\n"
                "Статус обновлён на «Выдача в процессе».",
                reply_markup=get_back_to_menu_keyboard()
            )

            # Notify user
            order = response.json()
            await notify_user_order_status(order["user_id"], order_id, "delivering")
        else:
            error = response.json().get("detail", "Unknown error")
            await callback.message.edit_text(
                f"❌ <b>Ошибка подтверждения</b>\n\n{error}",
                reply_markup=get_back_to_menu_keyboard()
            )
    except Exception as e:
        logger.error(f"Admin confirm failed: {e}")
        await callback.message.edit_text(
            "❌ Произошла ошибка. Попробуйте позже.",
            reply_markup=get_back_to_menu_keyboard()
        )

    await state.clear()


@dp.callback_query(F.data == "admin_confirm_no")
async def callback_admin_confirm_no(callback: CallbackQuery, state: FSMContext):
    """Cancel admin confirmation."""
    await callback.answer()
    await state.clear()
    await callback.message.edit_text("❌ Подтверждение отменено", reply_markup=get_web_app_keyboard())


# ============ Admin Notifications ============

async def notify_admin_new_order(
    order_id: int,
    pubg_id: str,
    uc_amount: int,
    client_uah: float,
    profit_uah: float
):
    """Send notification to admin about new paid order with profit breakdown.

    Calculates Midasbuy cost and margin based on catalog data and USD_TO_UAH_RATE.
    """
    if not bot_settings.ADMIN_CHAT_ID:
        logger.warning("ADMIN_CHAT_ID not configured, skipping admin notification")
        return

    try:
        # Fetch order details to get product cost info
        base_url = bot_settings.MINI_APP_URL.replace('/app', '')
        midasbuy_usd = 0.0
        midasbuy_uah = 0.0
        margin_pct = 0.0

        try:
            response = await http_client.get(
                f"{base_url}/api/orders/{order_id}",
                headers={"X-Admin-Secret": bot_settings.ADMIN_WEBHOOK_SECRET}
            )
            if response.is_success:
                order = response.json()
                cost_amount = order.get("cost_amount") or 0
                profit_amount = order.get("profit_amount") or 0
                total_amount = order.get("total_amount") or 0

                if cost_amount > 0:
                    midasbuy_uah = cost_amount
                    midasbuy_usd = midasbuy_uah / bot_settings.USD_TO_UAH_RATE
                    margin_pct = (profit_amount / midasbuy_uah) * 100 if midasbuy_uah > 0 else 0
        except Exception as e:
            logger.warning(f"Could not fetch order details for admin notification: {e}")

        text = (
            f"🔔 <b>Новый оплаченный заказ #{order_id}</b>\n\n"
            f"👤 PUBG ID: <code>{pubg_id}</code>\n"
            f"💎 UC: {uc_amount}\n"
            f"💰 Сумма клиента: {client_uah:.2f} UAH\n"
            f"💵 Midasbuy стоимость: ${midasbuy_usd:.2f} ({midasbuy_uah:.2f} UAH @ {bot_settings.USD_TO_UAH_RATE:.2f})\n"
            f"💸 Чистая прибыль: {profit_uah:.2f} UAH ({margin_pct:.1f}%)\n\n"
            f"⚡ Выполните пополнение и подтвердите выдачу:"
        )

        keyboard = InlineKeyboardMarkup(inline_keyboard=[
            [InlineKeyboardButton(
                text="✅ Подтвердить выдачу",
                callback_data=f"admin_confirm_{order_id}"
            )],
            [InlineKeyboardButton(
                text="❌ Отменить заказ",
                callback_data=f"admin_cancel_{order_id}"
            )]
        ])

        await bot.send_message(
            chat_id=bot_settings.ADMIN_CHAT_ID,
            text=text,
            reply_markup=keyboard
        )
    except Exception as e:
        logger.error(f"Failed to send admin notification: {e}")


async def notify_user_order_status(user_id: int, order_id: int, status: str):
    """Notify user about order status change."""
    try:
        status_messages = {
            "paid": "✅ Ваш заказ оплачен! Ожидайте выдачу UC (обычно 5-30 мин).",
            "delivering": "🚀 Админ начал выдачу UC...",
            "delivered": "🎉 UC успешно зачислены на ваш счёт! Проверьте в игре.",
            "failed": "❌ Заказ не выполнен. Обратитесь в поддержку.",
            "cancelled": "🚫 Заказ отменён администратором.",
        }

        text = status_messages.get(status, f"Статус заказа #{order_id}: {status}")
        await bot.send_message(chat_id=user_id, text=text)
    except Exception as e:
        logger.error(f"Failed to notify user {user_id}: {e}")


async def main():
    """Main bot entry point."""
    if not bot_settings.BOT_TOKEN:
        logger.error("BOT_TOKEN not configured!")
        return

    logger.info("Starting bot...")
    try:
        await dp.start_polling(bot)
    finally:
        await bot.session.close()
        await http_client.aclose()


if __name__ == "__main__":
    asyncio.run(main())