import asyncio
import logging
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
    """Handle /start command."""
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
        "• <b>Чаевые</b> — опционально, за الخدمة\n"
        "• <b>Статус заказа</b> — отслеживайте в Mini App\n\n"
        "❓ Остались вопросы? Напишите в поддержку."
    )
    await message.answer(help_text, reply_markup=get_web_app_keyboard())


@dp.callback_query(F.data == "my_orders")
async def callback_my_orders(callback: CallbackQuery):
    """Handle 'My Orders' button."""
    await callback.answer("Функция в разработке. Пока отслеживайте заказы в Mini App.", show_alert=True)


@dp.callback_query(F.data == "support")
async def callback_support(callback: CallbackQuery):
    """Handle 'Support' button."""
    await callback.answer(
        "💬 Для поддержки напишите: @support_username\n"
        "Или используйте кнопку в Mini App.",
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
async def notify_admin_new_order(order_id: int, pubg_id: str, uc_amount: int, amount: float):
    """Send notification to admin about new paid order."""
    if not bot_settings.ADMIN_CHAT_ID:
        logger.warning("ADMIN_CHAT_ID not configured, skipping admin notification")
        return

    try:
        text = (
            f"🔔 <b>Новый оплаченный заказ #{order_id}</b>\n\n"
            f"👤 PUBG ID: <code>{pubg_id}</code>\n"
            f"💎 UC: {uc_amount}\n"
            f"💰 Сумма: {amount:.2f} UAH\n\n"
            f"⚡ Выполните пополнение и подтвердите выдачу:"
        )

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


if __name__ == "__main__":
    asyncio.run(main())