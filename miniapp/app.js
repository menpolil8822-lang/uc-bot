/* ===================================
   UC Shop Mini App - Main Application Logic
   Vanilla JS with telegram-web-app.js SDK
   =================================== */

// API Base URL - will be set from Telegram Web App initData or fallback
let API_BASE = '';
let tg = window.Telegram.WebApp;

// State
const state = {
    products: [],
    selectedProduct: null,
    customUcAmount: null,
    promoCode: null,
    promoDiscount: 0,
    tipPercent: 5,
    orderData: null,
    currentOrderId: null,
    pollInterval: null,
};

// DOM Elements
const els = {};

// Initialize on DOM ready
document.addEventListener('DOMContentLoaded', async () => {
    cacheElements();
    setupEventListeners();
    await initTelegramWebApp();
    await loadCatalog();
    showScreen('catalog-screen');
});

function cacheElements() {
    // Screens
    els.catalogScreen = document.getElementById('catalog-screen');
    els.orderScreen = document.getElementById('order-screen');
    els.statusScreen = document.getElementById('status-screen');

    // Catalog
    els.packagesGrid = document.getElementById('packages-grid');
    els.customUcInput = document.getElementById('custom-uc-input');
    els.customPrice = document.getElementById('custom-price');
    els.customSelectBtn = document.getElementById('custom-select-btn');

    // Order Form
    els.orderForm = document.getElementById('order-form');
    els.pubgIdInput = document.getElementById('pubg-id');
    els.pubgIdError = document.getElementById('pubg-id-error');
    els.promoCodeInput = document.getElementById('promo-code');
    els.applyPromoBtn = document.getElementById('apply-promo-btn');
    els.promoSuccess = document.getElementById('promo-success');
    els.promoError = document.getElementById('promo-error');
    els.tipButtons = document.querySelectorAll('.tip-btn[data-tip]');
    els.tipCustomInput = document.getElementById('tip');
    els.emailInput = document.getElementById('email');
    els.submitOrderBtn = document.getElementById('submit-order-btn');

    // Summary
    els.summaryPackage = document.getElementById('summary-package');
    els.summaryPubg = document.getElementById('summary-pubg');
    els.summaryBase = document.getElementById('summary-base');
    els.summaryTip = document.getElementById('summary-tip');
    els.summaryTotal = document.getElementById('summary-total');
    els.promoRow = document.getElementById('promo-row');
    els.promoCodeDisplay = document.getElementById('promo-code-display');
    els.summaryPromo = document.getElementById('summary-promo');
    els.tipPercentDisplay = document.getElementById('tip-percent');

    // Modal
    els.paymentModal = document.getElementById('payment-modal');
    els.modalClose = document.getElementById('modal-close');
    els.paymentMethods = document.getElementById('payment-methods');

    // Status
    els.statusIcon = document.getElementById('status-icon');
    els.statusTitle = document.getElementById('status-title');
    els.statusDescription = document.getElementById('status-description');
    els.detailOrderId = document.getElementById('detail-order-id');
    els.detailPubg = document.getElementById('detail-pubg');
    els.detailUc = document.getElementById('detail-uc');
    els.detailAmount = document.getElementById('detail-amount');
    els.detailProvider = document.getElementById('detail-provider');
    els.payBtn = document.getElementById('pay-btn');
    els.copyIdBtn = document.getElementById('copy-id-btn');
    els.timelineItems = document.querySelectorAll('.timeline-item');
    els.timePending = document.getElementById('time-pending');
    els.timePaid = document.getElementById('time-paid');
    els.timeDelivering = document.getElementById('time-delivering');
    els.timeDelivered = document.getElementById('time-delivered');

    // Subtitle elements
    els.orderSubtitle = document.getElementById('order-subtitle');
    els.statusSubtitle = document.getElementById('status-subtitle');
}

function setupEventListeners() {
    // Custom UC input
    els.customUcInput.addEventListener('input', handleCustomUcInput);
    els.customSelectBtn.addEventListener('click', () => selectCustomPackage());

    // Package cards (delegated)
    els.packagesGrid.addEventListener('click', (e) => {
        const card = e.target.closest('.package-card:not(.custom-package)');
        if (card) {
            const productId = parseInt(card.dataset.productId, 10);
            selectProduct(productId);
        }
    });

    // PUBG ID validation
    els.pubgIdInput.addEventListener('input', validatePubgId);
    els.pubgIdInput.addEventListener('blur', validatePubgId);

    // Promo code
    els.applyPromoBtn.addEventListener('click', applyPromoCode);
    els.promoCodeInput.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') applyPromoCode();
    });

    // Tip buttons
    els.tipButtons.forEach(btn => {
        btn.addEventListener('click', () => selectTipPercent(parseInt(btn.dataset.tip, 10)));
    });
    els.tipCustomInput.addEventListener('input', (e) => {
        const val = parseInt(e.target.value, 10);
        if (!isNaN(val) && val >= 0 && val <= 100) {
            selectTipPercent(val);
        }
    });

    // Form submit
    els.orderForm.addEventListener('submit', handleOrderSubmit);

    // Modal
    els.modalClose.addEventListener('click', closePaymentModal);
    els.paymentModal.querySelector('.modal-overlay').addEventListener('click', closePaymentModal);

    // Status actions
    els.payBtn.addEventListener('click', () => {
        if (state.currentOrderId && state.orderData?.payment_url) {
            openPaymentUrl(state.orderData.payment_url);
        }
    });
    els.copyIdBtn.addEventListener('click', copyOrderId);

    // Telegram Web App events
    tg.onEvent('viewportChanged', () => {
        // Adjust layout if needed
    });

    tg.onEvent('themeChanged', () => {
        // Theme changed, CSS variables will auto-update
    });
}

async function initTelegramWebApp() {
    // Expand to full height
    tg.expand();

    // Set header color
    tg.setHeaderColor('#0d1b2a');

    // Get init data for API calls
    const initData = tg.initData;
    if (initData) {
        // Store for authenticated requests
        window.tgInitData = initData;
    }

    // Determine API base URL
    // In production, this should be your backend URL
    API_BASE = tg.initDataUnsafe?.start_param?.includes('http')
        ? new URL(tg.initDataUnsafe.start_param).origin
        : (window.location.origin.includes('localhost') ? 'http://localhost:8000' : window.location.origin);

    // Ready
    tg.ready();
}

async function loadCatalog() {
    try {
        const response = await fetch(`${API_BASE}/api/catalog`);
        if (!response.ok) throw new Error('Failed to load catalog');

        state.products = await response.json();
        renderCatalog();
    } catch (error) {
        console.error('Catalog load error:', error);
        showToast('Ошибка загрузки каталога', 'error');
        // Show demo products for development
        renderDemoCatalog();
    }
}

function renderCatalog() {
    els.packagesGrid.innerHTML = '';

    // Filter out custom packages
    const regularProducts = state.products.filter(p => !p.is_custom);
    const customProduct = state.products.find(p => p.is_custom);

    regularProducts.forEach(product => {
        const card = createPackageCard(product);
        els.packagesGrid.appendChild(card);
    });

    // Update custom package if exists
    if (customProduct) {
        updateCustomPackageUI(customProduct);
    }
}

function createPackageCard(product) {
    const card = document.createElement('div');
    card.className = 'package-card';
    card.dataset.productId = product.id;

    // Determine icon based on UC amount
    let icon = '💎';
    if (product.uc_amount >= 1800) icon = '💠';
    else if (product.uc_amount >= 660) icon = '💍';
    else if (product.uc_amount >= 325) icon = '💎';

    card.innerHTML = `
        <div class="package-icon">${icon}</div>
        <div class="package-info">
            <h3>${product.name || `${product.uc_amount} UC`}</h3>
            <p>${product.description || 'Пакет UC для PUBG Mobile'}</p>
        </div>
        <div class="package-price">
            <span class="price-tag">${product.price_uah.toFixed(2)} <small>UAH</small></span>
        </div>
    `;

    return card;
}

function updateCustomPackageUI(product) {
    els.customUcInput.min = product.min_uc || 60;
    els.customUcInput.max = product.max_uc || 10000;
    els.customUcInput.placeholder = `Напр. ${product.min_uc || 100}–${product.max_uc || 5000}`;
    state.customProduct = product;
}

function handleCustomUcInput(e) {
    const value = parseInt(e.target.value, 10);
    const product = state.customProduct;

    if (!product || isNaN(value)) {
        els.customPrice.textContent = 'Цена уточняется';
        els.customSelectBtn.disabled = true;
        return;
    }

    if (value < (product.min_uc || 60) || value > (product.max_uc || 10000)) {
        els.customPrice.textContent = `Мин: ${product.min_uc || 60}, Макс: ${product.max_uc || 10000}`;
        els.customSelectBtn.disabled = true;
        return;
    }

    // Calculate price proportionally (placeholder)
    const pricePerUc = product.price_uah / product.uc_amount;
    const estimatedPrice = (pricePerUc * value).toFixed(2);
    els.customPrice.textContent = `≈ ${estimatedPrice} UAH`;
    els.customSelectBtn.disabled = false;
    state.customUcAmount = value;
}

function selectCustomPackage() {
    if (state.customUcAmount && state.customProduct) {
        selectProduct(state.customProduct.id, state.customUcAmount);
    }
}

function selectProduct(productId, customQuantity = null) {
    const product = state.products.find(p => p.id === productId);
    if (!product) return;

    // Update UI
    document.querySelectorAll('.package-card').forEach(card => {
        card.classList.toggle('selected', parseInt(card.dataset.productId, 10) === productId);
    });

    state.selectedProduct = product;
    state.customUcAmount = customQuantity;

    // Show order screen
    showOrderScreen(product);
}

function showOrderScreen(product) {
    // Update subtitle
    const packageName = product.name || `${product.uc_amount} UC`;
    els.orderSubtitle.textContent = packageName;

    // Update summary
    els.summaryPackage.textContent = packageName;
    els.summaryBase.textContent = `${product.price_uah.toFixed(2)} UAH`;
    els.summaryPubg.textContent = '—';
    els.summaryTip.textContent = '—';
    els.summaryTotal.textContent = '—';
    els.promoRow.classList.add('hidden');
    els.tipPercentDisplay.textContent = state.tipPercent;

    // Reset form
    els.orderForm.reset();
    els.pubgIdInput.value = '';
    els.promoCodeInput.value = '';
    els.emailInput.value = '';
    state.promoCode = null;
    state.promoDiscount = 0;

    // Reset tip buttons
    els.tipButtons.forEach(btn => {
        btn.classList.toggle('active', parseInt(btn.dataset.tip, 10) === state.tipPercent);
    });
    els.tipCustomInput.value = state.tipPercent;

    // Clear errors
    clearFieldError(els.pubgIdInput);
    clearFieldError(els.promoCodeInput);
    els.promoSuccess.textContent = '';
    els.promoError.textContent = '';

    // Update summary calculation
    updateOrderSummary();

    showScreen('order-screen');

    // Focus PUBG ID input
    setTimeout(() => els.pubgIdInput.focus(), 100);
}

function validatePubgId() {
    const value = els.pubgIdInput.value.trim();
    const isValid = /^\d{5,12}$/.test(value);

    if (value === '') {
        clearFieldError(els.pubgIdInput);
        els.pubgIdError.textContent = '';
    } else if (!isValid) {
        setFieldError(els.pubgIdInput, 'PUBG ID должен содержать 5–12 цифр');
    } else {
        setFieldSuccess(els.pubgIdInput);
        els.pubgIdError.textContent = '';
    }

    // Update summary
    els.summaryPubg.textContent = value || '—';
    updateOrderSummary();

    return isValid;
}

function setFieldError(input, message) {
    input.classList.add('error');
    input.classList.remove('success');
    const errorEl = document.getElementById(`${input.id}-error`);
    if (errorEl) errorEl.textContent = message;
}

function setFieldSuccess(input) {
    input.classList.add('success');
    input.classList.remove('error');
}

function clearFieldError(input) {
    input.classList.remove('error', 'success');
    const errorEl = document.getElementById(`${input.id}-error`);
    if (errorEl) errorEl.textContent = '';
}

async function applyPromoCode() {
    const code = els.promoCodeInput.value.trim().toUpperCase();
    if (!code) return;

    els.applyPromoBtn.disabled = true;
    els.applyPromoBtn.textContent = 'Проверка...';

    try {
        const response = await fetch(`${API_BASE}/api/orders/validate-promo`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ code, product_id: state.selectedProduct?.id })
        });

        if (response.ok) {
            const data = await response.json();
            state.promoCode = code;
            state.promoDiscount = data.discount_amount || 0;
            els.promoCodeInput.classList.add('success');
            els.promoSuccess.textContent = `Промокод применён! Скидка: ${data.discount_amount?.toFixed(2) || data.discount_percent + '%'} UAH`;
            els.promoError.textContent = '';
        } else {
            const error = await response.json();
            throw new Error(error.detail || 'Неверный промокод');
        }
    } catch (error) {
        state.promoCode = null;
        state.promoDiscount = 0;
        els.promoCodeInput.classList.add('error');
        els.promoError.textContent = error.message;
        els.promoSuccess.textContent = '';
    } finally {
        els.applyPromoBtn.disabled = false;
        els.applyPromoBtn.textContent = 'Применить';
        updateOrderSummary();
    }
}

function selectTipPercent(percent) {
    state.tipPercent = Math.max(0, Math.min(100, percent));
    els.tipPercentDisplay.textContent = state.tipPercent;

    els.tipButtons.forEach(btn => {
        btn.classList.toggle('active', parseInt(btn.dataset.tip, 10) === state.tipPercent);
    });
    els.tipCustomInput.value = state.tipPercent;

    updateOrderSummary();
}

function updateOrderSummary() {
    if (!state.selectedProduct) return;

    const basePrice = state.selectedProduct.price_uah;
    const tipAmount = basePrice * (state.tipPercent / 100);
    const promoAmount = state.promoDiscount;
    const total = basePrice + tipAmount - promoAmount;

    els.summaryBase.textContent = `${basePrice.toFixed(2)} UAH`;
    els.summaryTip.textContent = `+${tipAmount.toFixed(2)} UAH`;
    els.summaryTotal.textContent = `${Math.max(0, total).toFixed(2)} UAH`;

    // Show/hide promo row
    if (state.promoCode && promoAmount > 0) {
        els.promoCodeDisplay.textContent = `(${state.promoCode})`;
        els.summaryPromo.textContent = `-${promoAmount.toFixed(2)} UAH`;
        els.promoRow.classList.remove('hidden');
    } else {
        els.promoRow.classList.add('hidden');
    }

    // Enable/disable submit button
    const pubgValid = validatePubgId();
    els.submitOrderBtn.disabled = !pubgValid;
}

async function handleOrderSubmit(e) {
    e.preventDefault();

    if (!validatePubgId()) {
        showToast('Введите корректный PUBG ID', 'error');
        els.pubgIdInput.focus();
        return;
    }

    if (!state.selectedProduct) {
        showToast('Выберите пакет UC', 'error');
        return;
    }

    const orderData = {
        product_id: state.selectedProduct.id,
        pubg_id: els.pubgIdInput.value.trim(),
        quantity: state.customUcAmount,
        tip: Math.round(state.selectedProduct.price_uah * (state.tipPercent / 100) * 100) / 100,
        promo_code: state.promoCode,
        email: els.emailInput.value.trim() || null
    };

    els.submitOrderBtn.disabled = true;
    els.submitOrderBtn.textContent = 'Создание заказа...';

    try {
        const response = await fetch(`${API_BASE}/api/orders`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(orderData)
        });

        if (!response.ok) {
            const error = await response.json();
            throw new Error(error.detail || 'Ошибка создания заказа');
        }

        const order = await response.json();
        state.orderData = order;
        state.currentOrderId = order.id;

        showToast('Заказ создан! Выберите способ оплаты', 'success');
        openPaymentModal(order);

    } catch (error) {
        showToast(error.message, 'error');
    } finally {
        els.submitOrderBtn.disabled = false;
        els.submitOrderBtn.textContent = 'Выбрать метод оплаты';
    }
}

function openPaymentModal(order) {
    // Render payment methods
    els.paymentMethods.innerHTML = '';

    const methods = [
        {
            id: 'liqpay',
            name: 'Карта (LiqPay)',
            desc: 'Visa / Mastercard / Google Pay / Apple Pay',
            icon: '💳',
            provider: 'liqpay'
        },
        {
            id: 'nowpayments',
            name: 'Криптовалюта (NOWPayments)',
            desc: 'USDT, BTC, ETH и другие',
            icon: '₿',
            provider: 'nowpayments'
        }
        // Add more when implemented
    ];

    methods.forEach(method => {
        const el = document.createElement('div');
        el.className = 'payment-method';
        el.dataset.provider = method.provider;
        el.innerHTML = `
            <div class="payment-method-icon">${method.icon}</div>
            <div class="payment-method-info">
                <div class="payment-method-name">${method.name}</div>
                <div class="payment-method-desc">${method.desc}</div>
            </div>
            <span class="payment-method-arrow">→</span>
        `;
        el.addEventListener('click', () => selectPaymentMethod(method.provider, order.id));
        els.paymentMethods.appendChild(el);
    });

    els.paymentModal.classList.remove('hidden');
    tg.MainButton.hide();
}

function closePaymentModal() {
    els.paymentModal.classList.add('hidden');
}

async function selectPaymentMethod(provider, orderId) {
    closePaymentModal();

    try {
        showToast('Создание платежа...', 'info');

        const response = await fetch(`${API_BASE}/api/orders/${orderId}/pay`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ provider })
        });

        if (!response.ok) {
            const error = await response.json();
            throw new Error(error.detail || 'Ошибка создания платежа');
        }

        const payment = await response.json();
        state.orderData.payment_url = payment.payment_url;
        state.orderData.payment_id = payment.payment_id;

        // Open payment URL
        openPaymentUrl(payment.payment_url);

        // Start polling for status
        startStatusPolling(orderId);

        // Show status screen
        showStatusScreen(orderId);

    } catch (error) {
        showToast(error.message, 'error');
    }
}

function openPaymentUrl(url) {
    // Use Telegram Web App's openLink for external URLs
    tg.openLink(url);
}

function showStatusScreen(orderId) {
    showScreen('status-screen');

    // Update UI with order data
    if (state.orderData) {
        els.detailOrderId.textContent = `#${state.orderData.id}`;
        els.detailPubg.textContent = state.orderData.pubg_id;
        els.detailUc.textContent = `${state.orderData.quantity} UC`;
        els.detailAmount.textContent = `${state.orderData.total_amount.toFixed(2)} UAH`;
        els.detailProvider.textContent = state.orderData.payment_provider?.toUpperCase() || '—';
    }

    els.statusSubtitle.textContent = `Заказ #${orderId}`;

    // Initial status
    updateStatusUI('pending');
}

function updateStatusUI(status) {
    const statusConfig = {
        pending: {
            icon: '⏳',
            title: 'Ожидание оплаты',
            desc: 'Оплатите заказ выбранным способом',
            showPayBtn: true
        },
        paid: {
            icon: '✅',
            title: 'Оплачено!',
            desc: 'Админ получит уведомление и вышлет UC в течение 5–30 минут',
            showPayBtn: false
        },
        delivering: {
            icon: '🚀',
            title: 'Выдача UC...',
            desc: 'Админ выполняет пополнение вашего счёта',
            showPayBtn: false
        },
        delivered: {
            icon: '🎉',
            title: 'UC зачислены!',
            desc: 'Проверьте баланс в игре. Спасибо за покупку!',
            showPayBtn: false
        },
        failed: {
            icon: '❌',
            title: 'Ошибка',
            desc: 'Оплата не прошла или заказ отменён. Попробуйте снова или напишите в поддержку.',
            showPayBtn: true
        },
        cancelled: {
            icon: '🚫',
            title: 'Отменён',
            desc: 'Заказ был отменён.',
            showPayBtn: false
        }
    };

    const config = statusConfig[status] || statusConfig.pending;

    els.statusIcon.textContent = config.icon;
    els.statusTitle.textContent = config.title;
    els.statusDescription.textContent = config.desc;
    els.payBtn.style.display = config.showPayBtn ? 'flex' : 'none';

    // Update timeline
    const statuses = ['pending', 'paid', 'delivering', 'delivered'];
    const currentIndex = statuses.indexOf(status);

    statuses.forEach((s, i) => {
        const item = document.querySelector(`.timeline-item[data-status="${s}"]`);
        if (!item) return;

        item.classList.remove('active', 'completed');
        if (i < currentIndex) {
            item.classList.add('completed');
        } else if (i === currentIndex) {
            item.classList.add('active');
        }
    });

    // Update timestamp for current status
    const now = new Date().toLocaleTimeString('uk-UA', { hour: '2-digit', minute: '2-digit' });
    const timeEl = document.getElementById(`time-${status}`);
    if (timeEl) timeEl.textContent = now;
}

function startStatusPolling(orderId) {
    if (state.pollInterval) clearInterval(state.pollInterval);

    state.pollInterval = setInterval(async () => {
        try {
            const response = await fetch(`${API_BASE}/api/orders/${orderId}`);
            if (!response.ok) return;

            const order = await response.json();

            if (order.status !== (state.orderData?.status)) {
                state.orderData = order;
                updateStatusUI(order.status);

                // Stop polling if terminal state
                if (['delivered', 'failed', 'cancelled'].includes(order.status)) {
                    clearInterval(state.pollInterval);
                    state.pollInterval = null;

                    // Haptic feedback
                    if (status === 'delivered') {
                        tg.HapticFeedback?.notificationOccurred?.('success');
                    } else if (status === 'failed') {
                        tg.HapticFeedback?.notificationOccurred?.('error');
                    }
                }
            }
        } catch (error) {
            console.error('Polling error:', error);
        }
    }, 5000); // Poll every 5 seconds
}

function showScreen(screenId) {
    document.querySelectorAll('.screen').forEach(screen => {
        screen.classList.remove('active');
    });
    document.getElementById(screenId).classList.add('active');
}

function copyOrderId() {
    if (!state.currentOrderId) return;

    navigator.clipboard.writeText(`#${state.currentOrderId}`).then(() => {
        showToast('ID заказа скопирован', 'success');
    }).catch(() => {
        showToast('Не удалось скопировать', 'error');
    });
}

function showToast(message, type = 'info') {
    const container = document.getElementById('toast-container');
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;

    const icons = {
        success: '✅',
        error: '❌',
        warning: '⚠️',
        info: 'ℹ️'
    };

    toast.innerHTML = `
        <span class="toast-icon">${icons[type]}</span>
        <span class="toast-message">${message}</span>
        <button class="toast-close" onclick="this.parentElement.remove()">×</button>
    `;

    container.appendChild(toast);

    // Auto remove after 4 seconds
    setTimeout(() => {
        toast.style.animation = 'slideInRight 0.3s ease reverse';
        setTimeout(() => toast.remove(), 300);
    }, 4000);
}

// Demo catalog for development when backend is not available
function renderDemoCatalog() {
    const demoProducts = [
        { id: 1, uc_amount: 60, name: '60 UC', description: 'Мини пакет', price_uah: 35.00, is_custom: false },
        { id: 2, uc_amount: 325, name: '325 UC', description: 'Популярный выбор', price_uah: 165.00, is_custom: false },
        { id: 3, uc_amount: 660, name: '660 UC', description: 'Выгодный пакет', price_uah: 320.00, is_custom: false },
        { id: 4, uc_amount: 1800, name: '1800 UC', description: 'Максимум выгоды', price_uah: 850.00, is_custom: false },
        { id: 5, uc_amount: 1000, name: 'Своё количество', description: 'От 60 до 10000 UC', price_uah: 500.00, is_custom: true, min_uc: 60, max_uc: 10000 }
    ];

    state.products = demoProducts;
    renderCatalog();
    showToast('Демо режим: используются тестовые цены', 'warning');
}

// Handle back button in Telegram Web App
tg.BackButton.onClick(() => {
    const activeScreen = document.querySelector('.screen.active');
    if (activeScreen?.id === 'order-screen') {
        showScreen('catalog-screen');
    } else if (activeScreen?.id === 'status-screen') {
        // Don't go back from status screen
    } else {
        tg.close();
    }
});

// Show back button on order and status screens
const observer = new MutationObserver(() => {
    const activeScreen = document.querySelector('.screen.active');
    if (activeScreen?.id === 'order-screen' || activeScreen?.id === 'status-screen') {
        tg.BackButton.show();
    } else {
        tg.BackButton.hide();
    }
});
observer.observe(document.getElementById('main-content'), { childList: true, subtree: true });

// Export for debugging
window.ucShop = { state, API_BASE };