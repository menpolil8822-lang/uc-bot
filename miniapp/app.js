/* ===================================
   Vendetta UC — Mini App logic
   =================================== */

let API_BASE = '';
const tg = window.Telegram.WebApp;

const state = {
    products: [],
    selectedProduct: null,
    customUcAmount: null,
    promoCode: null,
    promoDiscount: 0,
    tipPercent: 0,
    orderData: null,
    currentOrderId: null,
    pollInterval: null,
    search: '',
    tab: 'regular',
    activeGame: 'pubg',
    cart: [],
    paymentData: null,  // For payment screen
    customProduct: null,
};

const els = {};

document.addEventListener('DOMContentLoaded', async () => {
    cacheElements();
    setupEventListeners();
    initTelegramWebApp();
    await loadCatalog();
    showScreen('main-menu-screen');
});

function cacheElements() {
    // Screens
    els.catalogScreen = document.getElementById('catalog-screen');
    els.cartScreen = document.getElementById('cart-screen');
    els.orderScreen = document.getElementById('order-screen');
    els.statusScreen = document.getElementById('status-screen');
    els.mainMenuScreen = document.getElementById('main-menu-screen');
    els.paymentScreen = document.getElementById('payment-screen');
    els.profileScreen = document.getElementById('profile-screen');

    // Catalog elements
    els.packagesGrid = document.getElementById('packages-grid');
    els.customUcInput = document.getElementById('custom-uc-input');
    els.customPrice = document.getElementById('custom-price');
    els.customSelectBtn = document.getElementById('custom-select-btn');
    els.searchInput = document.getElementById('search-input');
    els.gamesScroll = document.getElementById('games-scroll');
    els.tabs = document.querySelectorAll('.tab');

    // Cart elements
    els.cartItems = document.getElementById('cart-items');
    els.cartEmpty = document.getElementById('cart-empty');
    els.cartTotalAmount = document.getElementById('cart-total-amount');
    els.cartCheckoutBtn = document.getElementById('cart-checkout-btn');

    // Order form elements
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

    els.summaryPackage = document.getElementById('summary-package');
    els.summaryPubg = document.getElementById('summary-pubg');
    els.summaryBase = document.getElementById('summary-base');
    els.summaryTip = document.getElementById('summary-tip');
    els.summaryTotal = document.getElementById('summary-total');
    els.promoRow = document.getElementById('promo-row');
    els.promoCodeDisplay = document.getElementById('promo-code-display');
    els.summaryPromo = document.getElementById('summary-promo');
    els.tipPercentDisplay = document.getElementById('tip-percent');

    // Payment modal
    els.paymentModal = document.getElementById('payment-modal');
    els.modalClose = document.getElementById('modal-close');
    els.paymentMethods = document.getElementById('payment-methods');

    // Payment screen elements
    els.paymentOrderId = document.getElementById('payment-order-id');
    els.paymentOrderDetails = document.getElementById('payment-order-details');
    els.paymentTotalAmount = document.getElementById('payment-total-amount');
    els.paymentMethodsSelect = document.getElementById('payment-methods-select');
    els.paymentCancelBtn = document.getElementById('payment-cancel-btn');

    // Profile screen elements
    els.profileName = document.getElementById('profile-name');
    els.profileId = document.getElementById('profile-id');
    els.referralLink = document.getElementById('referral-link');
    els.copyReferralBtn = document.getElementById('copy-referral-btn');
    els.referralCount = document.getElementById('referral-count');
    els.referralEarnings = document.getElementById('referral-earnings');
    els.orderHistory = document.getElementById('order-history');

    // Status screen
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
    els.timePending = document.getElementById('time-pending');
    els.timePaid = document.getElementById('time-paid');
    els.timeDelivering = document.getElementById('time-delivering');
    els.timeDelivered = document.getElementById('time-delivered');

    els.orderSubtitle = document.getElementById('order-subtitle');
    els.statusSubtitle = document.getElementById('status-subtitle');

    // Bottom nav
    els.navButtons = document.querySelectorAll('.nav-btn');
}

function setupEventListeners() {
    // Custom UC input
    els.customUcInput.addEventListener('input', handleCustomUcInput);
    els.customSelectBtn.addEventListener('click', () => selectCustomPackage());

    // Package cards
    els.packagesGrid.addEventListener('click', (e) => {
        const card = e.target.closest('.package-card');
        if (!card) return;
        selectProduct(parseInt(card.dataset.productId, 10));
    });

    // Search back button
    const searchBackBtn = document.querySelector('.search-back');
    if (searchBackBtn) {
        searchBackBtn.addEventListener('click', () => {
            showScreen('main-menu-screen');
            if (els.searchInput) els.searchInput.value = '';
            state.search = '';
            renderPackages();
        });
    }

    // Search
    if (els.searchInput) {
        els.searchInput.addEventListener('input', (e) => {
            state.search = e.target.value.trim().toLowerCase();
            renderPackages();
        });
    }

    // Tabs
    els.tabs.forEach(tab => {
        tab.addEventListener('click', () => {
            state.tab = tab.dataset.tab;
            els.tabs.forEach(t => t.classList.toggle('active', t === tab));
            renderPackages();
        });
    });

    // Main menu buttons - new structure
    document.querySelectorAll('.menu-item-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
            const action = btn.dataset.action;
            switch (action) {
                case 'open-catalog':
                    showScreen('catalog-screen');
                    break;
                case 'open-pubg':
                    showScreen('catalog-screen');
                    break;
                case 'open-promos':
                    showToast('Промокоды скоро будут доступны', 'info');
                    break;
                case 'open-referral':
                    showToast('Реферальная программа скоро', 'info');
                    break;
                case 'open-bonuses':
                    showToast('Бонусы за активность скоро', 'info');
                    break;
                default:
                    showScreen('catalog-screen');
            }
            try { tg.HapticFeedback?.impactOccurred?.('light'); } catch (e) { /* ignore */ }
        });
    });

    // Bottom nav
    els.navButtons.forEach(btn => {
        btn.addEventListener('click', () => {
            const tab = btn.dataset.tab;
            if (tab === 'home') {
                showScreen('main-menu-screen');
            } else if (tab === 'games') {
                showScreen('catalog-screen');
            } else if (tab === 'profile') {
                showProfileScreen();
            }
            els.navButtons.forEach(b => b.classList.toggle('active', b === btn));
        });
    });

    // Cart
    els.cartCheckoutBtn.addEventListener('click', () => {
        if (state.cart.length > 0) {
            showOrderScreen();
        }
    });

    // Order form
    els.pubgIdInput.addEventListener('input', validatePubgId);
    els.pubgIdInput.addEventListener('blur', validatePubgId);

    els.applyPromoBtn.addEventListener('click', applyPromoCode);
    els.promoCodeInput.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') applyPromoCode();
    });

    els.tipButtons.forEach(btn => {
        btn.addEventListener('click', () => selectTipPercent(parseInt(btn.dataset.tip, 10)));
    });
    els.tipCustomInput.addEventListener('input', (e) => {
        const val = parseInt(e.target.value, 10);
        if (!isNaN(val) && val >= 0 && val <= 100) selectTipPercent(val);
    });

    els.orderForm.addEventListener('submit', handleOrderSubmit);

    // Payment modal
    els.modalClose.addEventListener('click', closePaymentModal);
    els.paymentModal.querySelector('.modal-overlay').addEventListener('click', closePaymentModal);

    // Payment screen
    if (els.paymentCancelBtn) {
        els.paymentCancelBtn.addEventListener('click', () => {
            showScreen('status-screen');
        });
    }

    els.payBtn.addEventListener('click', () => {
        if (state.orderData?.payment_url) tg.openLink(state.orderData.payment_url);
    });
    els.copyIdBtn.addEventListener('click', copyOrderId);

    // Profile screen
    if (els.copyReferralBtn) {
        els.copyReferralBtn.addEventListener('click', copyReferralLink);
    }
}

function initTelegramWebApp() {
    try {
        tg.expand();
        tg.setHeaderColor('#0e141b');
        tg.setBackgroundColor('#0e141b');
    } catch (e) { /* not in Telegram */ }
    if (tg.initData) window.tgInitData = tg.initData;

    API_BASE = window.location.origin.includes('localhost')
        ? 'http://localhost:8000'
        : window.location.origin;

    try { tg.ready(); } catch (e) { /* ignore */ }
}

// Profile screen functions
async function showProfileScreen() {
    showScreen('profile-screen');
    await loadProfileData();
}

async function loadProfileData() {
    const userId = getUserId();
    if (!userId) {
        els.profileName.textContent = 'Не авторизован';
        els.profileId.textContent = 'ID: —';
        return;
    }

    try {
        const baseUrl = API_BASE.replace('/app', '');
        // Fetch user info
        const userResponse = await fetch(`${baseUrl}/api/users/${userId}`, {
            headers: { 'X-Admin-Secret': window.tgInitData || '' }
        });

        if (userResponse.ok) {
            const user = await userResponse.json();
            els.profileName.textContent = user.first_name || user.username || 'Игрок';
            els.profileId.textContent = `ID: ${userId}`;
        } else {
            els.profileName.textContent = 'Игрок';
            els.profileId.textContent = `ID: ${userId}`;
        }

        // Build referral link
        const referralLink = `${window.location.origin}/app?startapp=ref_${userId}`;
        els.referralLink.value = referralLink;

        // Fetch order history
        await loadOrderHistory(userId);

    } catch (error) {
        console.error('Profile load error:', error);
        els.profileName.textContent = 'Ошибка загрузки';
        els.profileId.textContent = `ID: ${userId}`;
    }
}

async function loadOrderHistory(userId) {
    try {
        const baseUrl = API_BASE.replace('/app', '');
        const response = await fetch(`${baseUrl}/api/orders/user/${userId}`, {
            headers: { 'X-Admin-Secret': window.tgInitData || '' }
        });

        if (!response.ok) {
            els.orderHistory.innerHTML = '<div class="loading">Не удалось загрузить заказы</div>';
            return;
        }

        const orders = await response.json();

        if (!orders.length) {
            els.orderHistory.innerHTML = '<div class="loading" style="text-align:center; padding: 40px;">Заказов пока нет</div>';
            return;
        }

        // Update referral stats (placeholder - would need backend support)
        els.referralCount.textContent = orders.filter(o => o.status === 'delivered').length;
        els.referralEarnings.textContent = orders.reduce((sum, o) => sum + (o.profit_amount || 0), 0).toFixed(0);

        els.orderHistory.innerHTML = orders.slice(0, 20).map(order => {
            const statusClass = order.status;
            const statusLabels = {
                'pending': 'Ожидание',
                'paid': 'Оплачен',
                'delivering': 'Выдача',
                'delivered': 'Выдан',
                'failed': 'Ошибка',
                'cancelled': 'Отменён'
            };
            return `
                <div class="order-history-item">
                    <div class="order-history-icon">🎮</div>
                    <div class="order-history-info">
                        <div class="order-history-id">Заказ #${order.id}</div>
                        <div class="order-history-details">
                            <span>${order.quantity} UC</span>
                            <span>${order.total_amount.toFixed(2)} ₴</span>
                            <span>${new Date(order.created_at).toLocaleDateString('ru-RU')}</span>
                        </div>
                    </div>
                    <span class="order-history-status ${statusClass}">${statusLabels[order.status] || order.status}</span>
                </div>
            `;
        }).join('');

    } catch (error) {
        console.error('Order history load error:', error);
        els.orderHistory.innerHTML = '<div class="loading">Ошибка загрузки</div>';
    }
}

function copyReferralLink() {
    if (!els.referralLink) return;
    els.referralLink.select();
    els.referralLink.setSelectionRange(0, 99999);
    navigator.clipboard.writeText(els.referralLink.value).then(() => {
        showToast('Реферальная ссылка скопирована!', 'success');
    }).catch(() => {
        showToast('Не удалось скопировать', 'error');
    });
}

async function loadCatalog() {
    try {
        const response = await fetch(`${API_BASE}/api/catalog`);
        if (!response.ok) throw new Error('Failed to load catalog');
        state.products = await response.json();
        renderPackages();
        updateCustomPackageUI();
    } catch (error) {
        console.error('Catalog load error:', error);
        showToast('Ошибка загрузки каталога', 'error');
        renderDemoCatalog();
    }
}

function renderPackages() {
    if (!els.packagesGrid) return;
    els.packagesGrid.innerHTML = '';

    let products = state.products.filter(p => !p.is_custom);

    if (state.tab === 'promo') {
        products = products.filter(p => p.uc_amount >= 660);
    }

    if (state.search) {
        products = products.filter(p =>
            `${p.name} ${p.uc_amount} ${p.description || ''}`.toLowerCase().includes(state.search)
        );
    }

    if (!products.length) {
        els.packagesGrid.innerHTML = `
            <div class="empty-state" style="grid-column: 1 / -1;">
                <div class="empty-state-icon">🔍</div>
                Ничего не найдено
            </div>`;
        return;
    }

    products.forEach(product => els.packagesGrid.appendChild(createPackageCard(product)));
}

function coinSizeClass(amount) {
    return amount >= 1800 ? 'big' : '';
}

function createPackageCard(product) {
    const card = document.createElement('div');
    card.className = 'package-card';
    card.dataset.productId = product.id;

    const isBonus = product.uc_amount >= 660;
    if (isBonus) card.classList.add('bonus');

    const coinClass = coinSizeClass(product.uc_amount);
    const stackClass = product.uc_amount >= 325 ? 'stack' : '';

    card.innerHTML = `
        <span class="coin-count-badge">${product.uc_amount} UC</span>
        <div class="uc-coin ${coinClass} ${stackClass}">
            <span>UC</span>
        </div>
        <div class="package-name">${product.name || `${product.uc_amount} UC`}</div>
        <div class="package-desc">${product.description || ''}</div>
        <div class="package-price">${formatPrice(product.price_uah)}<small>₴</small></div>
        <button class="btn-add-cart" data-product-id="${product.id}" data-name="${product.name || `${product.uc_amount} UC`}" data-price="${product.price_uah}" data-uc="${product.uc_amount}" data-custom="false">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <circle cx="9" cy="21" r="1"></circle>
                <circle cx="20" cy="21" r="1"></circle>
                <path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"></path>
            </svg>
            В корзину
        </button>
    `;

    const addBtn = card.querySelector('.btn-add-cart');
    addBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        const btn = e.currentTarget;
        const productData = {
            product_id: parseInt(btn.dataset.productId, 10),
            name: btn.dataset.name,
            price_uah: parseFloat(btn.dataset.price),
            uc_amount: parseInt(btn.dataset.uc, 10),
            is_custom: btn.dataset.custom === 'true',
        };
        addToCart(productData);
    });

    return card;
}

function formatPrice(value) {
    const n = Number(value) || 0;
    return n % 1 === 0 ? n.toFixed(0) : n.toFixed(2);
}

function updateCustomPackageUI() {
    const product = state.products.find(p => p.is_custom);
    if (!product || !els.customUcInput) return;
    els.customUcInput.min = product.min_uc || 60;
    els.customUcInput.max = product.max_uc || 10000;
    els.customUcInput.placeholder = `от ${product.min_uc || 60} до ${product.max_uc || 10000}`;
    state.customProduct = product;
    // Also set state.customProduct for use in other functions
}

function handleCustomUcInput(e) {
    const value = parseInt(e.target.value, 10);
    const product = state.customProduct;

    if (!product || isNaN(value)) {
        els.customPrice.textContent = '';
        els.customSelectBtn.disabled = true;
        return;
    }

    const min = product.min_uc || 60;
    const max = product.max_uc || 10000;

    if (value < min || value > max) {
        els.customPrice.textContent = `${min}–${max} UC`;
        els.customSelectBtn.disabled = true;
        return;
    }

    const pricePerUc = product.price_uah / product.uc_amount;
    els.customPrice.textContent = `≈ ${formatPrice(pricePerUc * value)} ₴`;
    els.customSelectBtn.disabled = false;
    state.customUcAmount = value;
}

function selectCustomPackage() {
    if (state.customUcAmount && state.customProduct) {
        const productData = {
            product_id: state.customProduct.id,
            name: `${state.customUcAmount} UC`,
            price_uah: (state.customProduct.price_uah / state.customProduct.uc_amount) * state.customUcAmount,
            uc_amount: state.customUcAmount,
            is_custom: true,
            custom_quantity: state.customUcAmount,
        };
        addToCart(productData);
    }
}

function addToCart(productData) {
    const existing = state.cart.find(item => item.product_id === productData.product_id && item.custom_quantity === productData.custom_quantity);
    if (existing) {
        existing.quantity = (existing.quantity || 1) + 1;
    } else {
        state.cart.push({
            ...productData,
            quantity: 1,
        });
    }
    updateCartUI();
    updateCartBadge();
    showToast(`${productData.name} добавлен в корзину`, 'success');
    try { tg.HapticFeedback?.impactOccurred?.('light'); } catch (e) { /* ignore */ }
}

function removeFromCart(index) {
    state.cart.splice(index, 1);
    updateCartUI();
    updateCartBadge();
}

function updateCartQuantity(index, delta) {
    const item = state.cart[index];
    if (!item) return;
    const newQty = (item.quantity || 1) + delta;
    if (newQty < 1) {
        removeFromCart(index);
        return;
    }
    item.quantity = newQty;
    updateCartUI();
    updateCartBadge();
}

function updateCartUI() {
    const isEmpty = state.cart.length === 0;
    els.cartEmpty.style.display = isEmpty ? 'block' : 'none';
    els.cartItems.style.display = isEmpty ? 'none' : 'block';
    els.cartCheckoutBtn.disabled = isEmpty;

    els.cartItems.innerHTML = '';
    let total = 0;

    state.cart.forEach((item, index) => {
        const itemTotal = item.price_uah * item.quantity;
        total += itemTotal;

        const el = document.createElement('div');
        el.className = 'cart-item';
        el.innerHTML = `
            <div class="cart-item-info">
                <div class="cart-item-name">${item.name}</div>
                <div class="cart-item-price">${formatPrice(item.price_uah)} ₴</div>
            </div>
            <div class="cart-item-qty">
                <button class="qty-btn" data-action="decrease" data-index="${index}">−</button>
                <span class="qty-value">${item.quantity}</span>
                <button class="qty-btn" data-action="increase" data-index="${index}">+</button>
            </div>
            <div class="cart-item-total">${formatPrice(itemTotal)} ₴</div>
            <button class="cart-item-remove" data-index="${index}" aria-label="Удалить">×</button>
        `;
        els.cartItems.appendChild(el);
    });

    els.cartTotalAmount.textContent = `${formatPrice(total)} ₴`;

    els.cartItems.querySelectorAll('.qty-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
            const index = parseInt(e.target.dataset.index, 10);
            const action = e.target.dataset.action;
            updateCartQuantity(index, action === 'increase' ? 1 : -1);
        });
    });
    els.cartItems.querySelectorAll('.cart-item-remove').forEach(btn => {
        btn.addEventListener('click', (e) => {
            const index = parseInt(e.target.dataset.index, 10);
            removeFromCart(index);
        });
    });
}

function updateCartBadge() {
    const badge = document.getElementById('cart-badge');
    const count = state.cart.reduce((sum, item) => sum + (item.quantity || 1), 0);
    if (badge) {
        badge.textContent = count;
        badge.style.display = count > 0 ? 'flex' : 'none';
    }
}

function selectProduct(productId, customQuantity = null) {
    const product = state.products.find(p => p.id === productId);
    if (!product) return;

    document.querySelectorAll('.package-card').forEach(card => {
        card.classList.toggle('selected', parseInt(card.dataset.productId, 10) === productId);
    });

    state.selectedProduct = product;
    state.customUcAmount = customQuantity;

    try { tg.HapticFeedback?.impactOccurred?.('light'); } catch (e) { /* ignore */ }

    const productData = {
        product_id: product.id,
        name: product.name || `${product.uc_amount} UC`,
        price_uah: product.price_uah,
        uc_amount: product.uc_amount,
        is_custom: false,
    };
    addToCart(productData);
    showScreen('cart-screen');
}

function effectivePrice(product) {
    if (product.is_custom && state.customUcAmount) {
        const perUc = product.price_uah / product.uc_amount;
        return perUc * state.customUcAmount;
    }
    return product.price_uah;
}

function showOrderScreen() {
    els.orderSubtitle.textContent = state.cart.map(i => `${i.name} × ${i.quantity}`).join(', ');
    const totalUc = state.cart.reduce((sum, item) => sum + item.uc_amount * item.quantity, 0);
    const basePrice = state.cart.reduce((sum, item) => sum + item.price_uah * item.quantity, 0);

    els.summaryPackage.textContent = `${totalUc} UC (${state.cart.length} поз.)`;
    els.summaryPubg.textContent = '—';

    els.promoRow.classList.add('hidden');
    els.tipPercentDisplay.textContent = state.tipPercent;

    els.orderForm.reset();
    els.pubgIdInput.value = '';
    els.promoCodeInput.value = '';
    els.emailInput.value = '';
    state.promoCode = null;
    state.promoDiscount = 0;

    els.tipButtons.forEach(btn => {
        btn.classList.toggle('active', parseInt(btn.dataset.tip, 10) === state.tipPercent);
    });
    els.tipCustomInput.value = state.tipPercent;

    clearFieldError(els.pubgIdInput);
    els.promoSuccess.textContent = '';
    els.promoError.textContent = '';

    updateOrderSummary();
    showScreen('order-screen');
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
            els.promoSuccess.textContent = `Промокод применён! Скидка: ${formatPrice(data.discount_amount)} ₴`;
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
    if (!state.cart.length) return;

    const basePrice = state.cart.reduce((sum, item) => sum + item.price_uah * item.quantity, 0);
    const tipAmount = basePrice * (state.tipPercent / 100);
    const promoAmount = state.promoDiscount;
    const total = Math.max(0, basePrice + tipAmount - promoAmount);

    els.summaryBase.textContent = `${formatPrice(basePrice)} ₴`;
    els.summaryTip.textContent = `+${formatPrice(tipAmount)} ₴`;
    els.summaryTotal.textContent = `${formatPrice(total)} ₴`;

    if (state.promoCode && promoAmount > 0) {
        els.promoCodeDisplay.textContent = `(${state.promoCode})`;
        els.summaryPromo.textContent = `-${formatPrice(promoAmount)} ₴`;
        els.promoRow.classList.remove('hidden');
    } else {
        els.promoRow.classList.add('hidden');
    }

    const pubgValid = /^\d{5,12}$/.test(els.pubgIdInput.value.trim());
    els.submitOrderBtn.disabled = !pubgValid;
}

function getUserId() {
    try {
        return tg.initDataUnsafe?.user?.id || null;
    } catch (e) {
        return null;
    }
}

async function handleOrderSubmit(e) {
    e.preventDefault();

    if (!validatePubgId()) {
        showToast('Введите корректный PUBG ID', 'error');
        els.pubgIdInput.focus();
        return;
    }
    if (!state.cart.length) {
        showToast('Корзина пуста', 'error');
        return;
    }

    const items = state.cart.map(item => ({
        product_id: item.product_id,
        quantity: item.custom_quantity || item.uc_amount,
    }));

    const basePrice = state.cart.reduce((sum, item) => sum + item.price_uah * item.quantity, 0);
    const orderData = {
        product_id: state.cart[0].product_id,
        pubg_id: els.pubgIdInput.value.trim(),
        quantity: state.cart.reduce((sum, item) => sum + item.uc_amount * item.quantity, 0),
        tip: Math.round(basePrice * (state.tipPercent / 100) * 100) / 100,
        promo_code: state.promoCode,
        email: els.emailInput.value.trim() || null,
        user_id: getUserId(),
        items: items,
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
            const error = await response.json().catch(() => ({}));
            throw new Error(error.detail || 'Ошибка создания заказа');
        }

        const order = await response.json();
        state.orderData = order;
        state.currentOrderId = order.id;
        state.cart = [];
        updateCartUI();
        updateCartBadge();

        // Show payment screen with payment method selection
        showPaymentScreen(order.id);
    } catch (error) {
        showToast(error.message, 'error');
    } finally {
        els.submitOrderBtn.disabled = false;
        els.submitOrderBtn.textContent = 'Выбрать метод оплаты';
    }
}

function openPaymentModal(order) {
    els.paymentMethods.innerHTML = '';

    const methods = [
        { id: 'liqpay', name: 'Банковская карта', desc: 'Visa / Mastercard / Google Pay / Apple Pay · UAH', icon: '💳', provider: 'liqpay', recommended: true },
        { id: 'monobank', name: 'Монобанк', desc: 'Оплата через приложение Монобанк', icon: '🏦', provider: 'monobank' },
        { id: 'fondy', name: 'Карта (Fondy)', desc: 'Visa / Mastercard через Fondy', icon: '💳', provider: 'fondy' },
        { id: 'wayforpay', name: 'WayForPay', desc: 'Карта, Google Pay, Apple Pay', icon: '💳', provider: 'wayforpay' },
        { id: 'nowpayments', name: 'Криптовалюта', desc: 'USDT, BTC, ETH и другие', icon: '₿', provider: 'nowpayments' },
    ];

    methods.forEach(method => {
        const el = document.createElement('div');
        el.className = `payment-method${method.recommended ? ' recommended' : ''}`;
        el.dataset.provider = method.provider;
        el.innerHTML = `
            ${method.recommended ? '<span class="payment-method-recommended">Рекомендуем</span>' : ''}
            <div class="payment-method-icon">${method.icon}</div>
            <div class="payment-method-info">
                <div class="payment-method-name">${method.name}</div>
                <div class="payment-method-desc">${method.desc}</div>
            </div>
            <span class="payment-method-arrow">›</span>
        `;
        el.addEventListener('click', () => selectPaymentMethod(method.provider, order.id));
        els.paymentMethods.appendChild(el);
    });

    els.paymentModal.classList.remove('hidden');
    try { tg.MainButton.hide(); } catch (e) { /* ignore */ }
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
            const error = await response.json().catch(() => ({}));

            // Handle specific error codes
            if (response.status === 503) {
                throw new Error(error.detail || 'Этот способ оплаты временно недоступен. Попробуйте другой.');
            }
            throw new Error(error.detail || 'Ошибка создания платежа');
        }

        const payment = await response.json();
        state.orderData.payment_url = payment.payment_url;
        state.orderData.payment_id = payment.payment_id;
        state.orderData.payment_provider = provider;

        showStatusScreen(orderId);
        startStatusPolling(orderId);

        tg.openLink(payment.payment_url);
    } catch (error) {
        showToast(error.message, 'error');
        showStatusScreen(orderId);
    }
}

function showStatusScreen(orderId) {
    showScreen('status-screen');

    if (state.orderData) {
        els.detailOrderId.textContent = `#${state.orderData.id}`;
        els.detailPubg.textContent = state.orderData.pubg_id;
        els.detailUc.textContent = `${state.orderData.quantity} UC`;
        els.detailAmount.textContent = `${formatPrice(state.orderData.total_amount)} ₴`;
        els.detailProvider.textContent = state.orderData.payment_provider?.toUpperCase() || '—';
    }
    els.statusSubtitle.textContent = `Заказ #${orderId}`;
    updateStatusUI(state.orderData?.status || 'pending');
}

// ===================================
// Payment Screen Functions
// ===================================
function showPaymentScreen(orderId) {
    showScreen('payment-screen');

    if (!state.orderData) return;

    const order = state.orderData;

    // Order ID
    els.paymentOrderId.textContent = `#${order.id}`;

    // Order details
    const totalUc = state.cart.length > 0
        ? state.cart.reduce((sum, item) => sum + item.uc_amount * item.quantity, 0)
        : order.quantity;

    const itemsHtml = state.cart.length > 0
        ? state.cart.map(item => `
            <div class="payment-order-item">
                <span class="payment-order-item-label">${item.name} × ${item.quantity}</span>
                <span class="payment-order-item-value">${formatPrice(item.price_uah * item.quantity)} ₴</span>
            </div>
        `).join('')
        : `
            <div class="payment-order-item">
                <span class="payment-order-item-label">${order.quantity} UC</span>
                <span class="payment-order-item-value">${formatPrice(order.total_amount)} ₴</span>
            </div>
        `;

    els.paymentOrderDetails.innerHTML = `
        <div class="payment-order-item">
            <span class="payment-order-item-label">PUBG ID</span>
            <span class="payment-order-item-value">${order.pubg_id}</span>
        </div>
        ${itemsHtml}
    `;

    // Total amount
    els.paymentTotalAmount.textContent = `${formatPrice(order.total_amount)} ₴`;

    // Render payment method options
    renderPaymentMethods(order.total_amount);
}

function renderPaymentMethods(amount) {
    if (!els.paymentMethodsSelect) return;

    const methods = [
        {
            id: 'liqpay',
            name: 'Банковская карта',
            desc: 'Visa / Mastercard / Google Pay / Apple Pay · UAH',
            icon: '💳',
            recommended: true,
        },
        {
            id: 'monobank',
            name: 'Монобанк',
            desc: 'Оплата через приложение Монобанк',
            icon: '🏦',
        },
        {
            id: 'fondy',
            name: 'Карта (Fondy)',
            desc: 'Visa / Mastercard через Fondy',
            icon: '💳',
        },
        {
            id: 'wayforpay',
            name: 'WayForPay',
            desc: 'Карта, Google Pay, Apple Pay',
            icon: '💳',
        },
        {
            id: 'nowpayments',
            name: 'Криптовалюта',
            desc: 'USDT, BTC, ETH и другие',
            icon: '₿',
        },
    ];

    els.paymentMethodsSelect.innerHTML = methods.map(method => `
        <div class="payment-method-option${method.recommended ? ' recommended' : ''}" data-provider="${method.id}">
            ${method.recommended ? '<span class="payment-method-recommended">Рекомендуем</span>' : ''}
            <div class="payment-method-option-icon">${method.icon}</div>
            <div class="payment-method-option-info">
                <div class="payment-method-option-name">${method.name}</div>
                <div class="payment-method-option-desc">${method.desc}</div>
            </div>
            <span class="payment-method-option-arrow">›</span>
        </div>
    `).join('');

    // Add click handlers
    els.paymentMethodsSelect.querySelectorAll('.payment-method-option').forEach(el => {
        el.addEventListener('click', () => {
            const provider = el.dataset.provider;
            selectPaymentMethod(provider, state.currentOrderId);
        });
    });
}

async function selectPaymentMethod(provider, orderId) {
    try {
        showToast('Создание платежа...', 'info');

        const response = await fetch(`${API_BASE}/api/orders/${orderId}/pay`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ provider })
        });

        if (!response.ok) {
            const error = await response.json().catch(() => ({}));

            // Handle specific error codes
            if (response.status === 503) {
                throw new Error(error.detail || 'Этот способ оплаты временно недоступен. Попробуйте другой.');
            }
            throw new Error(error.detail || 'Ошибка создания платежа');
        }

        const payment = await response.json();
        state.orderData.payment_url = payment.payment_url;
        state.orderData.payment_id = payment.payment_id;
        state.orderData.payment_provider = provider;

        showStatusScreen(orderId);
        startStatusPolling(orderId);

        // Open payment URL in Telegram Web App
        tg.openLink(payment.payment_url);
    } catch (error) {
        showToast(error.message, 'error');
        showStatusScreen(orderId);
    }
}


function updateStatusUI(status) {
    const statusConfig = {
        pending: { icon: '⏳', title: 'Ожидание оплаты', desc: 'Оплатите заказ выбранным способом', showPayBtn: !!state.orderData?.payment_url },
        paid: { icon: '✅', title: 'Оплачено!', desc: 'Админ вышлет UC в течение 5–30 минут', showPayBtn: false },
        delivering: { icon: '🚀', title: 'Выдача UC...', desc: 'Пополняем ваш счёт', showPayBtn: false },
        delivered: { icon: '🎉', title: 'UC зачислены!', desc: 'Проверьте баланс в игре. Спасибо за покупку!', showPayBtn: false },
        failed: { icon: '❌', title: 'Ошибка оплаты', desc: 'Оплата не прошла. Попробуйте снова.', showPayBtn: !!state.orderData?.payment_url },
        cancelled: { icon: '🚫', title: 'Отменён', desc: 'Заказ был отменён.', showPayBtn: false },
    };

    const config = statusConfig[status] || statusConfig.pending;

    els.statusIcon.textContent = config.icon;
    els.statusTitle.textContent = config.title;
    els.statusDescription.textContent = config.desc;
    els.payBtn.style.display = config.showPayBtn ? 'flex' : 'none';

    const statuses = ['pending', 'paid', 'delivering', 'delivered'];
    const currentIndex = statuses.indexOf(status);

    statuses.forEach((s, i) => {
        const item = document.querySelector(`.timeline-item[data-status="${s}"]`);
        if (!item) return;
        item.classList.remove('active', 'completed');
        if (i < currentIndex) item.classList.add('completed');
        else if (i === currentIndex) item.classList.add('active');
    });

    const timeEl = document.getElementById(`time-${status}`);
    if (timeEl && !timeEl.textContent.trim().startsWith('—')) return;
    if (timeEl) timeEl.textContent = new Date().toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
}

function startStatusPolling(orderId) {
    if (state.pollInterval) clearInterval(state.pollInterval);

    state.pollInterval = setInterval(async () => {
        try {
            const response = await fetch(`${API_BASE}/api/orders/${orderId}`);
            if (!response.ok) return;

            const order = await response.json();
            if (order.status !== state.orderData?.status) {
                state.orderData = { ...state.orderData, ...order };
                updateStatusUI(order.status);

                if (['delivered', 'failed', 'cancelled'].includes(order.status)) {
                    clearInterval(state.pollInterval);
                    state.pollInterval = null;
                    try {
                        if (order.status === 'delivered') tg.HapticFeedback?.notificationOccurred?.('success');
                        else if (order.status === 'failed') tg.HapticFeedback?.notificationOccurred?.('error');
                    } catch (e) { /* ignore */ }
                }
            }
        } catch (error) {
            console.error('Polling error:', error);
        }
    }, 5000);
}

function showScreen(screenId) {
    document.querySelectorAll('.screen').forEach(screen => screen.classList.remove('active'));
    const target = document.getElementById(screenId);
    if (target) target.classList.add('active');
}

function copyOrderId() {
    if (!state.currentOrderId) return;
    navigator.clipboard.writeText(`#${state.currentOrderId}`).then(() => {
        showToast('ID заказа скопирован', 'success');
    }).catch(() => showToast('Не удалось скопировать', 'error'));
}

function showToast(message, type = 'info') {
    const container = document.getElementById('toast-container');
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;

    const icons = { success: '✅', error: '❌', warning: '⚠️', info: 'ℹ️' };

    toast.innerHTML = `
        <span class="toast-icon">${icons[type]}</span>
        <span class="toast-message">${message}</span>
        <button class="toast-close" onclick="this.parentElement.remove()">×</button>
    `;

    container.appendChild(toast);
    setTimeout(() => {
        toast.style.animation = 'slideInRight 0.3s ease reverse';
        setTimeout(() => toast.remove(), 300);
    }, 4000);
}

function renderDemoCatalog() {
    state.products = [
        { id: 1, uc_amount: 60, name: '60 UC', description: 'Мини пакет', price_uah: 35, is_custom: false },
        { id: 2, uc_amount: 325, name: '325 UC', description: 'Популярный выбор', price_uah: 165, is_custom: false },
        { id: 3, uc_amount: 660, name: '660 UC', description: 'С бонусом', price_uah: 320, is_custom: false },
        { id: 4, uc_amount: 1800, name: '1800 UC', description: 'Максимум выгоды', price_uah: 850, is_custom: false },
        { id: 5, uc_amount: 1000, name: 'Своё количество', description: 'От 60 до 10000 UC', price_uah: 500, is_custom: true, min_uc: 60, max_uc: 10000 },
    ];
    renderPackages();
    updateCustomPackageUI();
    showToast('Демо-режим: тестовые цены', 'warning');
}

try {
    tg.BackButton.onClick(() => {
        const active = document.querySelector('.screen.active');
        if (active?.id === 'order-screen') showScreen('cart-screen');
        else if (active?.id === 'cart-screen') showScreen('catalog-screen');
        else if (active?.id === 'catalog-screen') showScreen('main-menu-screen');
        else if (active?.id !== 'status-screen') tg.close();
    });
} catch (e) { /* ignore */ }

try {
    new MutationObserver(() => {
        const active = document.querySelector('.screen.active');
        if (active?.id === 'order-screen' || active?.id === 'status-screen' || active?.id === 'cart-screen') tg.BackButton.show();
        else tg.BackButton.hide();
    }).observe(document.getElementById('main-content'), { childList: true, subtree: true, attributes: true });
} catch (e) { /* ignore */ }

window.ucShop = { state, API_BASE };