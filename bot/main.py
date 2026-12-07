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
    """FSM for order creation via bot (fallback for users without Mini App)."""
    waiting_pubg_id = State()
    waiting_quantity = State()
    waiting_payment_method = State()
    confirming = State()


class AdminFSM(StatesGroup):
    """FSM for admin actions."""
    confirming_delivery = State()
    entering_tracking = State()


class SupportFSM(StatesGroup):
    """FSM for support conversation."""
    waiting_message = State()
    waiting_reply = State()


class ReferralFSM(StatesGroup):
    """FSM for referral actions."""
    viewing_stats = State()


def get_web_app_keyboard() -> InlineKeyboardMarkup:
    """Create keyboard matching the exact layout requested:
    Row 1: 🛒 Открыть магазин UC (wide, WebApp)
    Row 2: 📲 Заказать через бота (wide, callback)
    Row 3: 📋 Мои заказы | 💬 Поддержка (two buttons)
    Row 4: 👥 Реферальная программа (wide, callback)
    Row 5: 📖 Помощь (wide, callback)
    """
    if not bot_settings.MINI_APP_URL:
        logger.warning("MINI_APP_URL not configured")
        return InlineKeyboardMarkup(inline_keyboard=[
            [InlineKeyboardButton(text="⚙️ Настроить Mini App URL", callback_data="config_needed")]
        ])

    return InlineKeyboardMarkup(inline_keyboard=[
        # Row 1: 🛒 Открыть магазин UC (wide)
        [InlineKeyboardButton(
            text="🛒 Открыть магазин UC",
            web_app=WebAppInfo(url=bot_settings.MINI_APP_URL)
        )],
        # Row 2: 📲 Заказать через бота (wide)
        [InlineKeyboardButton(
            text="📲 Заказать через бота",
            callback_data="buy_via_bot"
        )],
        # Row 3: 📋 Мои заказы | 💬 Поддержка (two in row)
        [
            InlineKeyboardButton(text="📋 Мои заказы", callback_data="my_orders"),
            InlineKeyboardButton(text="💬 Поддержка", callback_data="contact_support")
        ],
        # Row 4: 👥 Реферальная программа (wide)
        [InlineKeyboardButton(
            text="👥 Реферальная программа",
            callback_data="referral_stats"
        )],
        # Row 5: 📖 Помощь (wide)
        [InlineKeyboardButton(
            text="📖 Помощь",
            callback_data="show_help"
        )]
    ])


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
        "✨ <b>Добро пожаловать!</b>\n\n"
        "➤ Используйте меню для навигации:"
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
        "2. Выберите пакет или введите своё количество.\n"
        "3. Введите ваш PUBG ID (5–12 цифр).\n"
        "4. Выберите способ оплаты.\n"
        "5. Оплатите заказ.\n"
        "6. UC зачислятся на счёт вручную администратором (обычно 5–30 минут).\n\n"
        "<b>Частые вопросы:</b>\n"
        "• <b>PUBG ID</b> — ваш игровой ID (находится в профиле игры).\n"
        "• <b>Промокод</b> — введите его на этапе оформления заказа.\n"
        "• <b>Чаевые</b> — опционально, за сервис.\n"
        "• <b>Статус заказа</b> — отслеживайте в разделе «Мои заказы».\n\n"
        "<b>Реферальная программа:</b>\n"
        "• Приглашайте друзей по вашей ссылке.\n"
        "• Получайте бонусы за их заказы.\n"
        "• Ссылку можно получить в разделе «Реферальная программа».\n\n"
        "❓ Остались вопросы? Напишите в поддержку."
    )
    back_keyboard = InlineKeyboardMarkup(inline_keyboard=[
        [InlineKeyboardButton(text="◀️ Назад в главное меню", callback_data="back_to_menu")]
    ])
    await message.answer(help_text, reply_markup=back_keyboard)


@dp.callback_query(F.data == "show_help")
async def callback_show_help(callback: CallbackQuery):
    """Handle 'Help' button callback."""
    await callback.answer()
    help_text = (
        "📖 <b>ПОМОЩЬ</b>\n\n"
        "<b>Как купить UC:</b>\n"
        "1. Нажмите «Открыть магазин UC» (Mini App) или «Заказать через бота».\n"
        "2. Выберите пакет или введите своё количество.\n"
        "3. Введите ваш PUBG ID (5–12 цифр).\n"
        "4. Выберите способ оплаты.\n"
        "5. Оплатите заказ.\n"
        "6. UC зачислятся на счёт вручную администратором (обычно 5–30 минут).\n\n"
        "<b>Частые вопросы:</b>\n"
        "• <b>PUBG ID</b> — ваш игровой ID (находится в профиле игры).\n"
        "• <b>Промокод</b> — введите его на этапе оформления заказа.\n"
        "• <b>Чаевые</b> — опционально, за сервис.\n"
        "• <b>Статус заказа</b> — отслеживайте в разделе «Мои заказы».\n\n"
        "<b>Реферальная программа:</b>\n"
        "• Приглашайте друзей по вашей ссылке.\n"
        "• Получайте бонусы за их заказы.\n"
        "• Ссылку можно получить в разделе «Реферальная программа».\n\n"
        "❓ Остались вопросы? Напишите в поддержку."
    )
    back_keyboard = InlineKeyboardMarkup(inline_keyboard=[
        [InlineKeyboardButton(text="◀️ Назад в главное меню", callback_data="back_to_menu")]
    ])
    await callback.message.edit_text(help_text, reply_markup=back_keyboard)


@dp.callback_query(F.data == "my_orders")
async def callback_my_orders(callback: CallbackQuery):
    """Handle 'My Orders' button - fetch user's orders from API."""
    await callback.answer("Загружаю ваши заказы...")

    user_id = callback.from_user.id
    base_url = bot_settings.MINI_APP_URL.replace('/app', '')

    try:
        response = await http_client.get(
            f"{base_url}/api/orders/user/{user_id}",
            headers={"X-Admin-Secret": bot_settings.ADMIN_WEBHOOK_SECRET}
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
async def callback_back_to_menu(callback: CallbackQuery):
    """Return to main menu."""
    welcome_text = (
        "✨ <b>Добро пожаловать!</b>\n\n"
        "➤ Используйте меню для навигации:"
    )
    await callback.message.edit_text(welcome_text, reply_markup=get_web_app_keyboard())


@dp.callback_query(F.data == "support")
async def callback_support(callback: CallbackQuery):
    """Handle 'Support' button."""
    await callback.answer(
        "💬 Для поддержки:\n"
        "• Напишите в Telegram: @support_username\n"
        "• Или используйте кнопку в Mini App\n"
        "• Email: support@uc-shop.example.com",
        show_alert=True
    )


@dp.callback_query(F.data == "config_needed")
async def callback_config_needed(callback: CallbackQuery):
    """Handle config needed button."""
    await callback.answer(
        "⚙️ Mini App URL не настроен. Обратитесь к администратору.",
        show_alert=True
    )


# ============ New Menu Button Handlers ============

@dp.callback_query(F.data == "telegram_goods")
async def callback_telegram_goods(callback: CallbackQuery):
    """Handle 'Товары Telegram' button - placeholder for future."""
    await callback.answer("🚧 Раздел в разработке. Скоро будет доступен!", show_alert=True)


@dp.callback_query(F.data == "promo_codes")
async def callback_promo_codes(callback: CallbackQuery):
    """Handle 'Промокоды' button - show available promo codes."""
    await callback.answer()
    base_url = bot_settings.MINI_APP_URL.replace('/app', '')
    try:
        response = await http_client.get(
            f"{base_url}/api/promo-codes",
            headers={"X-Admin-Secret": bot_settings.ADMIN_WEBHOOK_SECRET}
        )
        if response.is_success:
            promos = response.json()
            if not promos:
                text = "💰 <b>Промокоды</b>\n\nАктивных промокодов пока нет."
            else:
                text = "💰 <b>Доступные промокоды</b>\n\n"
                for promo in promos:
                    if promo.get("is_active"):
                        discount = promo.get("discount_percent", 0)
                        text += f"• <code>{promo['code']}</code> — {discount}% скидки\n"
        else:
            text = "💰 <b>Промокоды</b>\n\nНе удалось загрузить список."
    except Exception as e:
        logger.error(f"Failed to load promo codes: {e}")
        text = "💰 <b>Промокоды</b>\n\nОшибка загрузки. Попробуйте позже."

    await callback.message.edit_text(
        text,
        reply_markup=InlineKeyboardMarkup(inline_keyboard=[
            [InlineKeyboardButton(text="🔙 Назад в меню", callback_data="back_to_menu")]
        ])
    )


@dp.callback_query(F.data == "all_games")
async def callback_all_games(callback: CallbackQuery):
    """Handle 'Все игры и сервисы' button - placeholder for future."""
    await callback.answer("🚧 Раздел в разработке. Скоро будет доступен!", show_alert=True)


@dp.callback_query(F.data == "vpn_offer")
async def callback_vpn_offer(callback: CallbackQuery):
    """Handle 'VPN' button - placeholder for future."""
    await callback.answer("🚧 VPN предложение в разработке. Скоро будет доступно!", show_alert=True)


# ============ FSM Handlers for Order Creation (Bot fallback) ============


# ============ FSM Handlers for Order Creation (Bot fallback) ============

async def get_payment_methods_keyboard() -> InlineKeyboardMarkup:
    """Create keyboard with payment method options."""
    return InlineKeyboardMarkup(inline_keyboard=[
        [InlineKeyboardButton(text="💳 Карта Украины (Visa/Mastercard)", callback_data="pay_liqpay")],
        [InlineKeyboardButton(text="🏦 Монобанк / ПриватБанк", callback_data="pay_monobank")],
        [InlineKeyboardButton(text="💎 Криптовалюта USDT", callback_data="pay_nowpayments")],
        [InlineKeyboardButton(text="⬅️ Назад", callback_data="back_to_pubg_id")],
    ])


async def get_cancel_keyboard() -> InlineKeyboardMarkup:
    """Create cancel keyboard."""
    return InlineKeyboardMarkup(inline_keyboard=[
        [InlineKeyboardButton(text="❌ Отменить", callback_data="cancel_order")],
    ])


@dp.callback_query(F.data == "buy_via_bot")
async def callback_buy_via_bot(callback: CallbackQuery, state: FSMContext):
    """Start order creation via bot (for users without Mini App)."""
    await callback.answer()
    await callback.message.edit_text(
        "📝 <b>Оформление заказа через бота</b>\n\n"
        "Введите ваш PUBG ID (5-12 цифр):\n\n"
        "<i>Ваш PUBG ID можно найти в профиле игры</i>",
        reply_markup=await get_cancel_keyboard()
    )
    await state.set_state(OrderFSM.waiting_pubg_id)


@dp.message(OrderFSM.waiting_pubg_id, F.text)
async def process_pubg_id(message: Message, state: FSMContext):
    """Process PUBG ID input."""
    pubg_id = message.text.strip()

    if not pubg_id.isdigit() or len(pubg_id) < 5 or len(pubg_id) > 12:
        await message.answer(
            "❌ <b>Неверный PUBG ID</b>\n\n"
            "PUBG ID должен содержать только цифры (5-12 символов).\n"
            "Попробуйте снова:",
            reply_markup=await get_cancel_keyboard()
        )
        return

    await state.update_data(pubg_id=pubg_id)
    await message.answer(
        f"✅ PUBG ID принят: <code>{pubg_id}</code>\n\n"
        "Выберите пакет UC или введите количество (от 60 до 10000):\n\n"
        "📦 Доступные пакеты:\n"
        "• 60 UC — 49 ₴\n"
        "• 325 UC — 230 ₴\n"
        "• 660 UC — 460 ₴\n"
        "• 1800 UC — 1150 ₴\n"
        "• 3850 UC — 2300 ₴\n"
        "• 8100 UC — 4600 ₴\n\n"
        "<i>Или введите своё количество цифрами</i>",
        reply_markup=await get_cancel_keyboard()
    )
    await state.set_state(OrderFSM.waiting_quantity)


@dp.message(OrderFSM.waiting_quantity, F.text)
async def process_quantity(message: Message, state: FSMContext):
    """Process UC quantity input."""
    try:
        quantity = int(message.text.strip())
        if quantity < 60 or quantity > 10000:
            raise ValueError()
    except ValueError:
        await message.answer(
            "❌ <b>Неверное количество</b>\n\n"
            "Введите число от 60 до 10000:",
            reply_markup=await get_cancel_keyboard()
        )
        return

    await state.update_data(quantity=quantity)

    # Calculate approximate price (60 UC = 49 UAH => ~0.817 UAH per UC)
    approx_price = round(quantity * 0.817, 2)

    await message.answer(
        f"✅ Количество: <b>{quantity} UC</b>\n"
        f"💰 Примерная стоимость: ~{approx_price} ₴\n\n"
        "Выберите способ оплаты:",
        reply_markup=await get_payment_methods_keyboard()
    )
    await state.set_state(OrderFSM.waiting_payment_method)


@dp.callback_query(OrderFSM.waiting_payment_method, F.data.startswith("pay_"))
async def process_payment_method(callback: CallbackQuery, state: FSMContext):
    """Process payment method selection."""
    method_map = {
        "pay_liqpay": ("liqpay", "💳 Карта Украины"),
        "pay_monobank": ("monobank", "🏦 Монобанк / ПриватБанк"),
        "pay_nowpayments": ("nowpayments", "💎 Криптовалюта USDT"),
    }

    provider, method_name = method_map.get(callback.data, (None, None))
    if not provider:
        await callback.answer("❌ Неизвестный способ оплаты", show_alert=True)
        return

    await callback.answer()
    await state.update_data(provider=provider)

    data = await state.get_data()
    pubg_id = data.get("pubg_id")
    quantity = data.get("quantity")
    approx_price = round(quantity * 0.817, 2)

    await callback.message.edit_text(
        f"📋 <b>Подтверждение заказа</b>\n\n"
        f"🆔 PUBG ID: <code>{pubg_id}</code>\n"
        f"💎 UC: {quantity}\n"
        f"💰 Сумма: ~{approx_price} ₴\n"
        f"💳 Способ: {method_name}\n\n"
        "Нажмите кнопку ниже для оплаты:",
        reply_markup=InlineKeyboardMarkup(inline_keyboard=[
            [InlineKeyboardButton(
                text="💳 Оплатить",
                callback_data=f"confirm_pay_{provider}"
            )],
            [InlineKeyboardButton(text="⬅️ Назад", callback_data="back_to_methods")],
        ])
    )
    await state.set_state(OrderFSM.confirming)


@dp.callback_query(F.data == "back_to_methods")
async def back_to_methods(callback: CallbackQuery, state: FSMContext):
    """Go back to payment methods selection."""
    await callback.answer()
    await callback.message.edit_text(
        "Выберите способ оплаты:",
        reply_markup=await get_payment_methods_keyboard()
    )
    await state.set_state(OrderFSM.waiting_payment_method)


@dp.callback_query(F.data == "back_to_pubg_id")
async def back_to_pubg_id(callback: CallbackQuery, state: FSMContext):
    """Go back to PUBG ID input."""
    await callback.answer()
    await callback.message.edit_text(
        "📝 <b>Оформление заказа через бота</b>\n\n"
        "Введите ваш PUBG ID (5-12 цифр):\n\n"
        "<i>Ваш PUBG ID можно найти в профиле игры</i>",
        reply_markup=await get_cancel_keyboard()
    )
    await state.set_state(OrderFSM.waiting_pubg_id)


@dp.callback_query(OrderFSM.confirming, F.data.startswith("confirm_pay_"))
async def confirm_payment(callback: CallbackQuery, state: FSMContext):
    """Confirm and create order, redirect to payment."""
    provider = callback.data.replace("confirm_pay_", "")
    data = await state.get_data()

    pubg_id = data.get("pubg_id")
    quantity = data.get("quantity")
    approx_price = round(quantity * 0.817, 2)

    # Create order via API
    base_url = bot_settings.MINI_APP_URL.replace('/app', '')
    try:
        response = await http_client.post(
            f"{base_url}/api/orders",
            json={
                "product_id": 7,  # Custom package
                "pubg_id": pubg_id,
                "quantity": quantity,
                "tip": 0,
                "promo_code": None,
                "email": None,
                "user_id": callback.from_user.id,
            },
            headers={"X-Admin-Secret": bot_settings.ADMIN_WEBHOOK_SECRET}
        )

        if not response.is_success:
            error = response.json().get("detail", "Unknown error")
            await callback.message.edit_text(
                f"❌ <b>Ошибка создания заказа</b>\n\n{error}",
                reply_markup=InlineKeyboardMarkup(inline_keyboard=[
                    [InlineKeyboardButton(text="🔙 В меню", callback_data="back_to_menu")]
                ])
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
                    [InlineKeyboardButton(text="🔄 Попробовать другой способ", callback_data="back_to_methods")],
                    [InlineKeyboardButton(text="🔙 В меню", callback_data="back_to_menu")]
                ])
            )
            return

        payment = pay_response.json()
        payment_url = payment["payment_url"]

        await callback.message.edit_text(
            f"✅ <b>Заказ #{order_id} создан!</b>\n\n"
            f"🆔 PUBG ID: <code>{pubg_id}</code>\n"
            f"💎 UC: {quantity}\n"
            f"💰 Сумма: {order['total_amount']:.2f} ₴\n\n"
            "Нажмите кнопку ниже для оплаты:",
            reply_markup=InlineKeyboardMarkup(inline_keyboard=[
                [InlineKeyboardButton(
                    text="💳 Перейти к оплате",
                    web_app=WebAppInfo(url=payment_url)
                )],
                [InlineKeyboardButton(text="🔙 В меню", callback_data="back_to_menu")]
            ])
        )

        await state.clear()

    except Exception as e:
        logger.error(f"Order creation failed: {e}")
        await callback.message.edit_text(
            "❌ <b>Произошла ошибка</b>\n\nПопробуйте позже или обратитесь в поддержку.",
            reply_markup=InlineKeyboardMarkup(inline_keyboard=[
                [InlineKeyboardButton(text="🔙 В меню", callback_data="back_to_menu")]
            ])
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


# ============ FSM Handlers for Support ============

@dp.callback_query(F.data == "contact_support")
async def callback_contact_support(callback: CallbackQuery, state: FSMContext):
    """Start support conversation."""
    await callback.answer()
    await callback.message.edit_text(
        "💬 <b>Связаться с поддержкой</b>\n\n"
        "Напишите ваше сообщение, и администратор ответит в ближайшее время.\n\n"
        "<i>Максимум 1000 символов</i>",
        reply_markup=InlineKeyboardMarkup(inline_keyboard=[
            [InlineKeyboardButton(text="❌ Отмена", callback_data="cancel_support")]
        ])
    )
    await state.set_state(SupportFSM.waiting_message)


@dp.message(SupportFSM.waiting_message, F.text)
async def process_support_message(message: Message, state: FSMContext):
    """Process support message and forward to admin."""
    text = message.text.strip()

    if len(text) > 1000:
        await message.answer(
            "❌ <b>Слишком длинное сообщение</b>\n\n"
            "Максимум 1000 символов. Сократите текст:",
            reply_markup=InlineKeyboardMarkup(inline_keyboard=[
                [InlineKeyboardButton(text="❌ Отмена", callback_data="cancel_support")]
            ])
        )
        return

    if not bot_settings.ADMIN_CHAT_ID:
        await message.answer(
            "❌ Поддержка временно недоступна. Попробуйте позже.",
            reply_markup=get_web_app_keyboard()
        )
        await state.clear()
        return

    # Forward to admin
    user = message.from_user
    admin_text = (
        f"📩 <b>Сообщение в поддержку</b>\n\n"
        f"👤 От: {user.first_name} (@{user.username or 'нет'})\n"
        f"🆔 ID: <code>{user.id}</code>\n\n"
        f"💬 Текст:\n{text}"
    )

    try:
        await bot.send_message(
            chat_id=bot_settings.ADMIN_CHAT_ID,
            text=admin_text,
            reply_markup=InlineKeyboardMarkup(inline_keyboard=[
                [InlineKeyboardButton(
                    text="✉️ Ответить",
                    callback_data=f"reply_support_{user.id}"
                )]
            ])
        )

        await message.answer(
            "✅ <b>Сообщение отправлено!</b>\n\n"
            "Администратор ответит вам в этом чате в ближайшее время.",
            reply_markup=get_web_app_keyboard()
        )
    except Exception as e:
        logger.error(f"Failed to forward support message: {e}")
        await message.answer(
            "❌ Не удалось отправить сообщение. Попробуйте позже.",
            reply_markup=get_web_app_keyboard()
        )

    await state.clear()


@dp.callback_query(F.data == "cancel_support")
async def cancel_support(callback: CallbackQuery, state: FSMContext):
    """Cancel support message."""
    await callback.answer()
    await state.clear()
    await callback.message.edit_text(
        "❌ <b>Обращение отменено</b>",
        reply_markup=get_web_app_keyboard()
    )


@dp.callback_query(F.data.startswith("reply_support_"))
async def callback_reply_support(callback: CallbackQuery, state: FSMContext):
    """Admin replies to support message."""
    user_id = int(callback.data.replace("reply_support_", ""))

    # Check if admin
    if str(callback.from_user.id) != bot_settings.ADMIN_CHAT_ID:
        await callback.answer("❌ Только администратор может отвечать", show_alert=True)
        return

    await callback.answer()
    await callback.message.edit_text(
        f"✉️ <b>Ответ пользователю {user_id}</b>\n\n"
        "Напишите ваш ответ (макс. 1000 символов):",
        reply_markup=InlineKeyboardMarkup(inline_keyboard=[
            [InlineKeyboardButton(text="❌ Отмена", callback_data="cancel_reply")]
        ])
    )
    await state.set_state(SupportFSM.waiting_reply)
    await state.update_data(support_user_id=user_id)


@dp.message(SupportFSM.waiting_reply, F.text)
async def process_admin_reply(message: Message, state: FSMContext):
    """Process admin reply and send to user."""
    data = await state.get_data()
    user_id = data.get("support_user_id")
    reply_text = message.text.strip()

    if len(reply_text) > 1000:
        await message.answer(
            "❌ <b>Слишком длинный ответ</b>\n\n"
            "Максимум 1000 символов. Сократите текст:",
            reply_markup=InlineKeyboardMarkup(inline_keyboard=[
                [InlineKeyboardButton(text="❌ Отмена", callback_data="cancel_reply")]
            ])
        )
        return

    try:
        await bot.send_message(
            chat_id=user_id,
            text=f"💬 <b>Ответ от поддержки:</b>\n\n{reply_text}"
        )
        await message.answer("✅ Ответ отправлен пользователю!")
    except Exception as e:
        logger.error(f"Failed to send admin reply: {e}")
        await message.answer("❌ Не удалось отправить ответ. Пользователь может быть заблокирован.")

    await state.clear()


@dp.callback_query(F.data == "cancel_reply")
async def cancel_reply(callback: CallbackQuery, state: FSMContext):
    """Cancel admin reply."""
    await callback.answer()
    await state.clear()
    await callback.message.edit_text("❌ Ответ отменён")


# ============ FSM Handlers for Referral ============

@dp.callback_query(F.data == "referral_stats")
async def callback_referral_stats(callback: CallbackQuery, state: FSMContext):
    """Show referral statistics."""
    await callback.answer()
    user_id = callback.from_user.id
    base_url = bot_settings.MINI_APP_URL.replace('/app', '')

    try:
        response = await http_client.get(
            f"{base_url}/api/users/{user_id}",
            headers={"X-Admin-Secret": bot_settings.ADMIN_WEBHOOK_SECRET}
        )

        if not response.is_success:
            await callback.answer("❌ Ошибка загрузки", show_alert=True)
            return

        user = response.json()
        referral_link = f"{bot_settings.MINI_APP_URL}?startapp=ref_{user_id}"

        # Get referral stats from orders
        orders_response = await http_client.get(
            f"{base_url}/api/orders/user/{user_id}",
            headers={"X-Admin-Secret": bot_settings.ADMIN_WEBHOOK_SECRET}
        )

        referral_count = 0
        referral_earnings = 0
        if orders_response.is_success:
            orders = orders_response.json()
            # Count referred users (simplified - in reality would need separate tracking)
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
    referral_link = f"{bot_settings.MINI_APP_URL}?startapp=ref_{user_id}"

    await callback.answer(
        f"Ссылка: {referral_link}\n\nНажмите и удерживайте для копирования",
        show_alert=True
    )


# ============ Admin FSM Handlers ============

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
                reply_markup=InlineKeyboardMarkup(inline_keyboard=[
                    [InlineKeyboardButton(text="🔙 В меню", callback_data="back_to_menu")]
                ])
            )

            # Notify user
            order = response.json()
            await notify_user_order_status(order["user_id"], order_id, "delivering")
        else:
            error = response.json().get("detail", "Unknown error")
            await callback.message.edit_text(
                f"❌ <b>Ошибка подтверждения</b>\n\n{error}",
                reply_markup=InlineKeyboardMarkup(inline_keyboard=[
                    [InlineKeyboardButton(text="🔙 В меню", callback_data="back_to_menu")]
                ])
            )
    except Exception as e:
        logger.error(f"Admin confirm failed: {e}")
        await callback.message.edit_text(
            "❌ Произошла ошибка. Попробуйте позже.",
            reply_markup=InlineKeyboardMarkup(inline_keyboard=[
                [InlineKeyboardButton(text="🔙 В меню", callback_data="back_to_menu")]
            ])
        )

    await state.clear()


@dp.callback_query(F.data == "admin_confirm_no")
async def callback_admin_confirm_no(callback: CallbackQuery, state: FSMContext):
    """Cancel admin confirmation."""
    await callback.answer()
    await state.clear()
    await callback.message.edit_text("❌ Подтверждение отменено", reply_markup=get_web_app_keyboard())


# Admin notifications
async def notify_admin_new_order(order_id: int, pubg_id: str, uc_amount: int, amount: float, profit: float = 0):
    """Send notification to admin about new paid order."""
    if not bot_settings.ADMIN_CHAT_ID:
        logger.warning("ADMIN_CHAT_ID not configured, skipping admin notification")
        return

    try:
        text = (
            f"🔔 <b>Новый оплаченный заказ #{order_id}</b>\n\n"
            f"👤 PUBG ID: <code>{pubg_id}</code>\n"
            f"💎 UC: {uc_amount}\n"
            f"💰 Сумма клиента: {amount:.2f} UAH\n"
        )
        if profit > 0:
            text += f"💵 Прибыль: {profit:.2f} UAH\n"
        text += f"\n⚡ Выполните пополнение через Midasbuy и подтвердите выдачу:"

        keyboard = InlineKeyboardMarkup(inline_keyboard=[
            [InlineKeyboardButton(
                text="✅ Подтвердить выдачу",
                callback_data=f"admin_confirm_{order_id}"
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