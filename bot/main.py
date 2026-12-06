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
from bot.config import bot_settings

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

# Initialize bot and dispatcher
bot = Bot(
    token=bot_settings.BOT_TOKEN,
    default=DefaultBotProperties(parse_mode=ParseMode.HTML)
)
dp = Dispatcher()

# HTTP client for API calls
http_client = httpx.AsyncClient(timeout=10.0)


def get_web_app_keyboard() -> InlineKeyboardMarkup:
    """Create keyboard with Web App button."""
    if not bot_settings.MINI_APP_URL:
        logger.warning("MINI_APP_URL not configured")
        return InlineKeyboardMarkup(inline_keyboard=[
            [InlineKeyboardButton(text="⚙️ Настроить Mini App URL", callback_data="config_needed")]
        ])

    return InlineKeyboardMarkup(inline_keyboard=[
        [InlineKeyboardButton(
            text="🛒 Открыть магазин UC",
            web_app=WebAppInfo(url=bot_settings.MINI_APP_URL)
        )],
        [InlineKeyboardButton(text="📋 Мои заказы", callback_data="my_orders"),
         InlineKeyboardButton(text="💬 Поддержка", callback_data="support")]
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
        "🎮 <b>Добро пожаловать в магазин UC для PUBG Mobile!</b>\n\n"
        "Здесь вы можете быстро и безопасно купить UC (Unknown Cash) "
        "для пополнения счета в PUBG Mobile.\n\n"
        "🔹 Мгновенная выдача после оплаты\n"
        "🔹 Поддержка карт (UAH) и криптовалют\n"
        "🔹 Прозрачные цены без скрытых комиссий\n\n"
        "Нажмите кнопку ниже, чтобы открыть магазин:"
    )

    await message.answer(
        welcome_text,
        reply_markup=get_web_app_keyboard()
    )


@dp.message(Command("help"))
async def cmd_help(message: Message):
    """Handle /help command."""
    help_text = (
        "📖 <b>Помощь</b>\n\n"
        "<b>Как купить UC:</b>\n"
        "1. Нажмите «Открыть магазин UC»\n"
        "2. Выберите пакет или введите своё количество\n"
        "3. Введите ваш PUBG ID (5-12 цифр)\n"
        "4. Выберите способ оплаты\n"
        "5. Оплатите заказ\n"
        "6. UC зачислятся на счёт вручную админом (обычно 5-30 мин)\n\n"
        "<b>Частые вопросы:</b>\n"
        "• <b>PUBG ID</b> — ваш игровой ID (находится в профиле игры)\n"
        "• <b>Промокод</b> — введите на этапе оформления заказа\n"
        "• <b>Чаевые</b> — опционально, за сервис\n"
        "• <b>Статус заказа</b> — отслеживайте в Mini App\n\n"
        "❓ Остались вопросы? Напишите в поддержку."
    )
    await message.answer(help_text, reply_markup=get_web_app_keyboard())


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
        "🎮 <b>Добро пожаловать в магазин UC для PUBG Mobile!</b>\n\n"
        "Здесь вы можете быстро и безопасно купить UC (Unknown Cash) "
        "для пополнения счета в PUBG Mobile.\n\n"
        "🔹 Мгновенная выдача после оплаты\n"
        "🔹 Поддержка карт (UAH) и криптовалют\n"
        "🔹 Прозрачные цены без скрытых комиссий\n\n"
        "Нажмите кнопку ниже, чтобы открыть магазин:"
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
                url=f"{bot_settings.MINI_APP_URL}/admin/confirm/{order_id}"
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