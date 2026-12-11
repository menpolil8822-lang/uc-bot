/* ===================================
   Vendetta UC — Mini App logic
   Anime Girl Purple Theme — Full redesign per examples 98-100
   Floating curved nav, purple/gold alternating fields, outline select buttons
   =================================== */

let API_BASE = '';
const tg = (window.Telegram && window.Telegram.WebApp) || {};

const state = {
    products: [],
    search: '',
    tab: 'regular',
    cart: [],
    promoCode: null,
    promoDiscount: 0,
    tipPercent: 0,
    pubgId: '',
    email: '',
    orderData: null,
    currentOrderId: null,
    pollInterval: null,
    selectedPaymentProvider: null,
    userStats: { orders: 0, uc_sold: 0, referrals: 0, referral_uc: 0, totalSpent: 0, firstPurchase: null },
    customUcAmount: 325,
    customQty: 1,
    deferredPrompt: null,
};

// ============ CACHE ELEMENTS ============
let els = {};

document.addEventListener('DOMContentLoaded', async () => {
    cacheElements();
    setupEventListeners();
    initTelegramWebApp();

    await upsertUser();
    await loadCatalog();
    await loadUserStats();
    showScreen('catalog-screen');
    checkPwaInstall();
    renderCategoryStrip();
});

function cacheElements() {
    // Screens
    els.catalogScreen = document.getElementById('catalog-screen');
    els.cartScreen = document.getElementById('cart-screen');
    els.statusScreen = document.getElementById('status-screen');
    els.profileScreen = document.getElementById('profile-screen');

    // Catalog
    els.catTabs = document.querySelectorAll('.cat-tab');
    els.packagesGrid = document.getElementById('packages-grid');
    els.customUcInput = document.getElementById('custom-uc-input');
    els.customPricePreview = document.getElementById('custom-price-preview');
    els.customAddBtn = document.getElementById('custom-add-btn');
    els.catalogSearch = document.getElementById('catalog-search');
    els.categoryStrip = document.getElementById('category-strip');

    // Header
    els.headerCartBadge = document.getElementById('header-cart-badge');
    els.headerCartBtn = document.getElementById('header-cart');
    els.headerBackBtn = document.getElementById('header-back');

    // Screen back buttons
    els.cartBackBtn = document.getElementById('cart-back');
    els.statusBackBtn = document.getElementById('status-back');
    els.profileBackBtn = document.getElementById('profile-back');

    // Cart screen
    els.cartItems = document.getElementById('cart-items');
    els.pubgIdInput = document.getElementById('cart-pubg-id');
    els.pubgNickname = document.getElementById('cart-pubg-nickname');
    els.pubgError = document.getElementById('cart-pubg-error');
    els.promoCodeInput = document.getElementById('cart-promo-code');
    els.promoSuccess = document.getElementById('cart-promo-success');
    els.promoError = document.getElementById('cart-promo-error');
    els.tipsInput = document.getElementById('cart-tips');
    els.cartTotalValue = document.getElementById('cart-total-value');
    els.cartPayBtn = document.getElementById('cart-pay-btn');
    els.cartFields = document.getElementById('cart-fields');

    // Floating cart bar (legacy)
    els.floatingCartBar = document.getElementById('floating-cart-bar');

    // Payment modal
    els.paymentModal = document.getElementById('payment-modal');
    els.paymentBackdrop = document.getElementById('payment-backdrop');
    els.paymentClose = document.getElementById('payment-close');
    els.paymentMethods = document.getElementById('payment-methods');
    els.paymentTotalValue = document.getElementById('payment-total-value');
    els.paymentBuyBtn = document.getElementById('payment-buy-btn');

    // Status screen
    els.statusIcon = document.getElementById('status-icon');
    els.statusTitle = document.getElementById('status-title');
    els.statusDescription = document.getElementById('status-description');
    els.statusSubtitle = document.getElementById('status-subtitle');
    els.detailOrderId = document.getElementById('detail-order-id');
    els.detailPubg = document.getElementById('detail-pubg');
    els.detailUc = document.getElementById('detail-uc');
    els.detailAmount = document.getElementById('detail-amount');
    els.detailProvider = document.getElementById('detail-provider');
    els.progressTracker = document.getElementById('progress-tracker');
    els.payBtn = document.getElementById('pay-btn');

    // Profile screen
    els.profileName = document.getElementById('profile-name');
    els.referralLink = document.getElementById('referral-link');
    els.copyReferralBtn = document.getElementById('copy-referral-btn');
    els.referralBalls = document.getElementById('referral-balls');
    els.referralCount = document.getElementById('referral-count');
    els.ordersCount = document.getElementById('orders-count');
    els.spentTotal = document.getElementById('spent-total');
    els.profileFirstPurchase = document.getElementById('profile-first-purchase');
    els.orderHistory = document.getElementById('order-history');
    els.refreshHistoryBtn = document.getElementById('refresh-history');

    // Floating curved navigation
    els.floatingNav = document.getElementById('floating-nav');
    els.navItems = document.querySelectorAll('.nav-item[data-screen]');
}

function setupEventListeners() {
    // Category tabs (regular / promo)
    els.catTabs.forEach(tab => {
        tab.addEventListener('click', () => {
            state.tab = tab.dataset.tab;
            els.catTabs.forEach(t => t.classList.toggle('active', t === tab));
            renderPackages();
        });
    });

    // Search input in header
    if (els.catalogSearch) {
        els.catalogSearch.addEventListener('input', (e) => {
            state.search = e.target.value.toLowerCase();
            renderPackages();
        });
    }

    // Custom UC input
    if (els.customUcInput) {
        els.customUcInput.addEventListener('input', (e) => {
            const value = parseInt(e.target.value, 10);
            if (!isNaN(value) && value >= 325 && value <= 81000) {
                state.customUcAmount = value;
                updateCustomPricePreview();
            }
        });
    }

    // Custom add to cart button
    if (els.customAddBtn) {
        els.customAddBtn.addEventListener('click', addCustomToCart);
    }

    // Package cards — event delegation
    if (els.packagesGrid) {
        els.packagesGrid.addEventListener('click', (e) => handlePackageGridClick(e));
    }

    // Header back
    if (els.headerBackBtn) {
        els.headerBackBtn.addEventListener('click', () => {
            const active = document.querySelector('.screen.active');
            if (active?.id === 'status-screen' || active?.id === 'profile-screen') {
                showScreen('catalog-screen');
            } else if (active?.id === 'catalog-screen') {
                if (tg.close) tg.close();
            }
        });
    }

    // Header cart — open cart screen
    if (els.headerCartBtn) {
        els.headerCartBtn.addEventListener('click', () => {
            if (state.cart.length === 0) return;
            openCartScreen();
        });
    }

    // Floating cart bar (legacy)
    if (els.floatingCartBar) {
        els.floatingCartBar.addEventListener('click', () => {
            if (state.cart.length === 0) return;
            openCartScreen();
        });
    }

    // Screen back buttons
    if (els.cartBackBtn) {
        els.cartBackBtn.addEventListener('click', () => showScreen('catalog-screen'));
    }
    if (els.statusBackBtn) {
        els.statusBackBtn.addEventListener('click', () => showScreen('catalog-screen'));
    }
    if (els.profileBackBtn) {
        els.profileBackBtn.addEventListener('click', () => showScreen('catalog-screen'));
    }

    // Cart screen — toggle payment mode
    document.querySelectorAll('.toggle-btn[data-mode]').forEach(btn => {
        btn.addEventListener('click', () => {
            document.querySelectorAll('.toggle-btn[data-mode]').forEach(b =>
                b.classList.toggle('active', b === btn)
            );
        });
    });

    // PUBG ID validation
    if (els.pubgIdInput) {
        els.pubgIdInput.addEventListener('input', validatePubgId);
        els.pubgIdInput.addEventListener('blur', validatePubgId);
    }

    // Promo code — Enter key
    if (els.promoCodeInput) {
        els.promoCodeInput.addEventListener('keypress', (e) => {
            if (e.key === 'Enter') applyPromoCode();
        });
    }

    // Tips input
    if (els.tipsInput) {
        els.tipsInput.addEventListener('input', (e) => {
            const val = parseInt(e.target.value, 10);
            if (!isNaN(val) && val >= 0 && val <= 100) selectTipPercent(val);
        });
    }

    // Cart pay button — open payment modal
    if (els.cartPayBtn) {
        els.cartPayBtn.addEventListener('click', openPaymentModal);
    }

    // Payment modal
    if (els.paymentBackdrop) els.paymentBackdrop.addEventListener('click', closePaymentModal);
    if (els.paymentClose) els.paymentClose.addEventListener('click', closePaymentModal);
    if (els.paymentBuyBtn) {
        els.paymentBuyBtn.addEventListener('click', createOrderAndPay);
    }

    // Profile
    if (els.copyReferralBtn) {
        els.copyReferralBtn.addEventListener('click', copyReferralLink);
    }
    if (els.refreshHistoryBtn) {
        els.refreshHistoryBtn.addEventListener('click', () => loadProfileData());
    }

    // Floating curved navigation
    els.navItems.forEach(btn => {
        btn.addEventListener('click', () => {
            const screenId = btn.dataset.screen;
            if (screenId) {
                showScreen(screenId);
                els.navItems.forEach(b => b.classList.toggle('active', b === btn));
                try { if (tg.HapticFeedback) tg.HapticFeedback.impactOccurred('light'); } catch (e) { /* ignore */ }
            }
        });
    });

    // Telegram Back button
    try {
        if (tg.BackButton) {
            tg.BackButton.onClick(() => {
                const active = document.querySelector('.screen.active');
                if (active?.id === 'catalog-screen') {
                    if (tg.close) tg.close();
                } else if (active?.id === 'status-screen' || active?.id === 'profile-screen') {
                    showScreen('catalog-screen');
                }
            });
        }
    } catch (e) { /* ignore */ }

    // Dynamic Back button visibility
    try {
        new MutationObserver(() => {
            const active = document.querySelector('.screen.active');
            if (active?.id === 'status-screen' || active?.id === 'profile-screen') {
                try { if (tg.BackButton) tg.BackButton.show(); } catch (e) { /* ignore */ }
            } else {
                try { if (tg.BackButton) tg.BackButton.hide(); } catch (e) { /* ignore */ }
            }
        }).observe(document.getElementById('app'), { childList: true, subtree: true, attributes: true });
    } catch (e) { /* ignore */ }
}

function initTelegramWebApp() {
    try {
        if (tg.expand) tg.expand();
        if (tg.setHeaderColor) tg.setHeaderColor('#0d0518');
        if (tg.setBackgroundColor) tg.setBackgroundColor('#0d0518');
        if (tg.setBottomBarColor) tg.setBottomBarColor('#0d0518');
    } catch (e) { /* not in Telegram */ }
    if (tg.initData) window.tgInitData = tg.initData;

    if (tg.initDataUnsafe?.start_param) {
        window.referrerParam = tg.initDataUnsafe.start_param;
    }

    API_BASE = window.location.origin.includes('localhost')
        ? 'http://localhost:8000'
        : window.location.origin;

    try { if (tg.ready) tg.ready(); } catch (e) { /* ignore */ }
}

function getUserId() {
    return tg.initDataUnsafe?.user?.id || null;
}

async function upsertUser() {
    const userId = getUserId();
    if (!userId) return;

    const userData = {
        id: userId,
        username: tg.initDataUnsafe?.user?.username,
        first_name: tg.initDataUnsafe?.user?.first_name,
        last_name: tg.initDataUnsafe?.user?.last_name,
        language_code: tg.initDataUnsafe?.user?.language_code,
    };

    if (window.referrerParam && window.referrerParam.startsWith('ref_')) {
        const refId = parseInt(window.referrerParam.slice(4), 10);
        if (refId && refId !== userId) {
            userData.referrer_id = refId;
        }
    }

    try {
        const baseUrl = API_BASE.replace('/app', '');
        await fetch(`${baseUrl}/api/users/upsert`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(userData)
        });
    } catch (e) {
        console.warn('User sync failed:', e);
    }
}

async function loadUserStats() {
    const userId = getUserId();
    if (!userId) return;

    try {
        const baseUrl = API_BASE.replace('/app', '');
        const response = await fetch(`${baseUrl}/api/orders/user/${userId}`);

        if (!response.ok) return;

        const orders = await response.json();
        const deliveredOrders = orders.filter(o => o.status === 'delivered');
        state.userStats.orders = deliveredOrders.length;
        state.userStats.uc_sold = deliveredOrders.reduce((sum, o) => sum + (o.quantity || 0), 0);
        state.userStats.referrals = deliveredOrders.length;
        state.userStats.referral_uc = deliveredOrders.reduce((sum, o) => sum + (o.profit_amount || 0), 0);
        state.userStats.totalSpent = deliveredOrders.reduce((sum, o) => sum + (o.total_amount || 0), 0);

        // Find first purchase date
        if (deliveredOrders.length > 0) {
            const firstOrder = deliveredOrders.reduce((a, b) =>
                new Date(a.created_at) < new Date(b.created_at) ? a : b
            );
            state.userStats.firstPurchase = new Date(firstOrder.created_at).toLocaleDateString('ru-RU');
        }
    } catch (e) {
        console.warn('Failed to load user stats:', e);
    }
}

/* -------- Catalog -------- */
async function loadCatalog() {
    try {
        const response = await fetch(`${API_BASE}/api/catalog`);
        if (!response.ok) throw new Error('Failed to load catalog');
        state.products = await response.json();
        renderPackages();
        updateCustomPricePreview();
    } catch (error) {
        console.error('Catalog load error:', error);
        showToast('Ошибка загрузки каталога', 'error');
        renderDemoCatalog();
    }
}

function renderDemoCatalog() {
    const demo = [
        { id: 100, uc_amount: 325, name: '325 UC', description: '300 + 25 UC бонус', price_uah: 240, cost_uah: 227, profit_uah: 13, is_custom: false },
        { id: 101, uc_amount: 660, name: '660 UC', description: '600 + 60 UC бонус', price_uah: 475, cost_uah: 455, profit_uah: 20, is_custom: false },
        { id: 102, uc_amount: 1800, name: '1800 UC', description: '1500 + 300 UC бонус', price_uah: 1190, cost_uah: 1137, profit_uah: 53, is_custom: false },
        { id: 103, uc_amount: 3850, name: '3850 UC', description: '3000 + 850 UC бонус', price_uah: 2370, cost_uah: 2275, profit_uah: 95, is_custom: false },
        { id: 104, uc_amount: 8100, name: '8100 UC', description: '6000 + 2100 UC бонус', price_uah: 4740, cost_uah: 4550, profit_uah: 190, is_custom: false },
        { id: 105, uc_amount: 16200, name: '16200 UC', description: '12000 + 4200 UC бонус', price_uah: 9500, cost_uah: 9100, profit_uah: 400, is_custom: false },
        { id: 106, uc_amount: 24300, name: '24300 UC', description: '18000 + 6300 UC бонус', price_uah: 14300, cost_uah: 13650, profit_uah: 650, is_custom: false },
        { id: 107, uc_amount: 32400, name: '32400 UC', description: '24000 + 8400 UC бонус', price_uah: 19000, cost_uah: 18200, profit_uah: 800, is_custom: false },
        { id: 108, uc_amount: 40500, name: '40500 UC', description: '30000 + 10500 UC бонус', price_uah: 23800, cost_uah: 22750, profit_uah: 1050, is_custom: false },
        { id: 109, uc_amount: 81000, name: '81000 UC', description: '60000 + 21000 UC бонус', price_uah: 47400, cost_uah: 45500, profit_uah: 1900, is_custom: false },
        { id: 200, uc_amount: 8100, name: 'Своё количество', description: 'От 325 до 81000 UC', price_uah: 4740, cost_uah: 4550, profit_uah: 190, is_custom: true, min_uc: 325, max_uc: 81000 },
    ];
    state.products = demo;
    renderPackages();
    updateCustomPricePreview();
}

function renderPackages() {
    if (!els.packagesGrid) return;
    els.packagesGrid.innerHTML = '';

    let products = state.products.filter(p => !p.is_custom);

    if (state.tab === 'promo') {
        products = products.filter(p => p.uc_amount >= 3850);
    }

    if (state.search) {
        products = products.filter(p =>
            `${p.name} ${p.uc_amount} ${p.description || ''}`.toLowerCase().includes(state.search)
        );
    }

    if (!products.length) {
        els.packagesGrid.innerHTML = `
            <div class="empty-state" style="grid-column: 1 / -1; text-align: center; padding: var(--space-10); color: var(--text-muted);">
                <div style="font-size: 3rem; margin-bottom: var(--space-3);">🔍</div>
                Ничего не найдено
            </div>`;
        return;
    }

    products.forEach(product => els.packagesGrid.appendChild(createPackageCard(product)));
}

function showScreen(screenId) {
    document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
    const el = document.getElementById(screenId);
    if (el) el.classList.add('active');
}

function clearFieldError(el) {
    if (!el) return;
    el.classList.remove('error');
}

function setFieldError(el) {
    if (!el) return;
    el.classList.add('error');
}

function setFieldSuccess(el) {
    if (!el) return;
    el.classList.add('success');
}

function getUcCoinImg(product) {
    const imgMap = {
        325: '/static/assets/uc-325.png',
        660: '/static/assets/uc-660.webp',
        1800: '/static/assets/uc-1800.webp',
        3850: '/static/assets/uc-3850.webp',
        8100: '/static/assets/uc-8100.webp',
        16200: '/static/assets/uc-16200.png',
        24300: '/static/assets/uc-24300.png',
        32400: '/static/assets/uc-32400.png',
        40500: '/static/assets/uc-40500.png',
        81000: '/static/assets/uc-81000.png',
    };
    const path = imgMap[product.uc_amount];
    if (!path) return '';
    return `<img class="uc-coin-img" src="${path}" alt="${product.uc_amount} UC" width="140" height="140">`;
}

function createPackageCard(product) {
    const card = document.createElement('div');
    card.className = 'package-card';
    if (product.uc_amount >= 3850) card.classList.add('promo');
    card.dataset.productId = product.id;

    const bonusUc = getBonusUc(product.uc_amount);
    const cartQty = getCartQty(product.id);
    const hasInCart = cartQty > 0;

    card.innerHTML = `
        ${getUcCoinImg(product)}
        <div class="package-uc">${product.uc_amount} UC</div>
        ${bonusUc ? `<div class="package-bonus">+${bonusUc} бонус</div>` : ''}
        <div class="package-price-row">
            <span class="package-price">${formatPrice(product.price_uah)}</span>
            <span class="package-currency">₴</span>
        </div>
        <button class="btn-select${hasInCart ? ' hidden' : ''}" data-product-id="${product.id}" data-name="${product.name || `${product.uc_amount} UC`}" data-price="${product.price_uah}" data-uc="${product.uc_amount}" data-custom="false" data-cost="${product.cost_uah || 0}" data-profit="${product.profit_uah || 0}">
            <span>Выбрать</span>
        </button>
        <div class="card-stepper${hasInCart ? ' visible' : ''}">
            <button class="stepper-btn-sm card-stepper-dec" data-product-id="${product.id}" aria-label="Уменьшить">−</button>
            <span class="stepper-value card-stepper-value">${cartQty || 1}</span>
            <button class="stepper-btn-sm card-stepper-inc" data-product-id="${product.id}" aria-label="Увеличить">+</button>
        </div>
    `;

    const selectBtn = card.querySelector('.btn-select');
    selectBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        const productData = {
            product_id: parseInt(selectBtn.dataset.productId, 10),
            name: selectBtn.dataset.name,
            price_uah: parseFloat(selectBtn.dataset.price),
            uc_amount: parseInt(selectBtn.dataset.uc, 10),
            is_custom: selectBtn.dataset.custom === 'true',
            cost_uah: parseFloat(selectBtn.dataset.cost || 0),
            profit_uah: parseFloat(selectBtn.dataset.profit || 0),
        };
        updateCartQuantityByProduct(product.id, 1, productData);
        syncCardStepper(card);
    });

    card.querySelector('.card-stepper-dec').addEventListener('click', (e) => {
        e.stopPropagation();
        updateCartQuantityByProduct(product.id, -1);
        syncCardStepper(card);
    });

    card.querySelector('.card-stepper-inc').addEventListener('click', (e) => {
        e.stopPropagation();
        updateCartQuantityByProduct(product.id, 1);
        syncCardStepper(card);
    });

    return card;
}

function getBonusUc(amount) {
    if (amount === 325) return 25;
    if (amount === 660) return 60;
    if (amount === 1800) return 300;
    if (amount === 3850) return 850;
    if (amount === 8100) return 2100;
    if (amount === 16200) return 4200;
    if (amount === 24300) return 6300;
    if (amount === 32400) return 8400;
    if (amount === 40500) return 10500;
    if (amount === 81000) return 21000;
    return 0;
}

function formatPrice(value) {
    const n = Number(value) || 0;
    return n % 1 === 0 ? n.toFixed(0) : n.toFixed(2);
}

function handlePackageGridClick(e) {
    const selectBtn = e.target.closest('.btn-select');
    if (selectBtn) return;

    const card = e.target.closest('.package-card');
    if (!card) return;

    document.querySelectorAll('.package-card').forEach(c => c.classList.remove('selected'));
    card.classList.add('selected');
}

function updateCustomPricePreview() {
    const priceEl = document.querySelector('#custom-price-preview .price-value');
    if (!priceEl) return;

    const customProduct = state.products.find(p => p.is_custom);
    if (!customProduct) return;

    const pricePerUc = customProduct.price_uah / customProduct.uc_amount;
    const totalPrice = pricePerUc * state.customUcAmount * state.customQty;

    priceEl.textContent = formatPrice(totalPrice);
}

function addCustomToCart() {
    const customProduct = state.products.find(p => p.is_custom);
    if (!customProduct || !state.customUcAmount) return;

    const pricePerUc = customProduct.price_uah / customProduct.uc_amount;
    const costPerUc = (customProduct.cost_uah || 0) / customProduct.uc_amount;
    const profitPerUc = (customProduct.profit_uah || 0) / customProduct.uc_amount;

    const productData = {
        product_id: customProduct.id,
        name: `${state.customUcAmount} UC`,
        price_uah: pricePerUc * state.customUcAmount,
        uc_amount: state.customUcAmount,
        is_custom: true,
        custom_quantity: state.customUcAmount,
        cost_uah: costPerUc * state.customUcAmount,
        profit_uah: profitPerUc * state.customUcAmount,
    };

    for (let i = 0; i < state.customQty; i++) {
        addToCart(productData);
    }

    state.customUcAmount = 325;
    state.customQty = 1;
    if (els.customUcInput) els.customUcInput.value = 325;
    updateCustomPricePreview();
}

function getCartQty(productId) {
    const item = state.cart.find(i => i.product_id === productId && !i.is_custom);
    return item ? (item.quantity || 1) : 0;
}

function getCartItem(productId) {
    return state.cart.find(i => i.product_id === productId && !i.is_custom) || null;
}

function updateCartQuantityByProduct(productId, delta, productData) {
    const item = getCartItem(productId);

    if (!item) {
        if (delta > 0 && productData) {
            state.cart.push({ ...productData, quantity: 1 });
        }
    } else {
        const newQty = (item.quantity || 1) + delta;
        if (newQty < 1) {
            state.cart = state.cart.filter(i => i !== item);
        } else {
            item.quantity = newQty;
        }
    }

    updateCartUI();
    updateCartBadge();
    updateFloatingCartBar();
    try { if (tg.HapticFeedback) tg.HapticFeedback.impactOccurred('light'); } catch (e) { /* ignore */ }
}

function syncCardStepper(card) {
    if (!card) return;
    const productId = parseInt(card.dataset.productId, 10);
    const qty = getCartQty(productId);
    const btn = card.querySelector('.btn-select');
    const stepper = card.querySelector('.card-stepper');
    const valueEl = card.querySelector('.card-stepper-value');
    if (valueEl) valueEl.textContent = qty || 1;
    if (btn) btn.classList.toggle('hidden', qty > 0);
    if (stepper) stepper.classList.toggle('visible', qty > 0);
}

function syncAllCardSteppers() {
    document.querySelectorAll('.package-card').forEach(syncCardStepper);
}

function addToCart(productData) {
    const existing = state.cart.find(item =>
        item.product_id === productData.product_id &&
        item.custom_quantity === productData.custom_quantity
    );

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
    try { if (tg.HapticFeedback) tg.HapticFeedback.impactOccurred('light'); } catch (e) { /* ignore */ }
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
}

function updateCartUI() {
    renderCartUI();
    updateCartBadge();
    updateFloatingCartBar();
    syncAllCardSteppers();
}

function updateCartBadge() {
    const count = state.cart.reduce((sum, item) => sum + (item.quantity || 1), 0);
    if (els.headerCartBadge) {
        els.headerCartBadge.textContent = count;
        els.headerCartBadge.style.display = count > 0 ? 'flex' : 'none';
    }
    if (els.floatingCartBar && count > 0) {
        els.floatingCartBar.classList.remove('hidden');
    }
}

function updateFloatingCartBar() {
    if (!els.floatingCartBar) return;
    const count = state.cart.reduce((sum, item) => sum + (item.quantity || 1), 0);
    if (count > 0) {
        els.floatingCartBar.classList.remove('hidden');
        const totalEl = els.floatingCartBar.querySelector('.floating-cart-total');
        if (totalEl) totalEl.textContent = `${formatPrice(getCartTotal())} ₴`;
    } else {
        els.floatingCartBar.classList.add('hidden');
    }
}

function getCartTotal() {
    const basePrice = state.cart.reduce((sum, item) => sum + item.price_uah * item.quantity, 0);
    const tipAmount = basePrice * (state.tipPercent / 100);
    return Math.max(0, basePrice + tipAmount - state.promoDiscount);
}

function openCartScreen() {
    showScreen('cart-screen');
    renderCartUI();
    updateCartBadge();
    updateFloatingCartBar();
}

function renderCartUI() {
    if (!els.cartItems) return;

    if (state.cart.length === 0) {
        els.cartItems.innerHTML = `
            <div style="text-align: center; padding: var(--space-8); color: var(--text-muted);">
                <svg width="64" height="64" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" style="margin: 0 auto var(--space-3); opacity: 0.5;">
                    <circle cx="9" cy="21" r="1"></circle>
                    <circle cx="20" cy="21" r="1"></circle>
                    <path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"></path>
                </svg>
                <p style="font-weight: 700; margin-bottom: var(--space-1);">Корзина пуста</p>
                <span style="font-size: 0.9rem;">Добавьте пакеты UC из каталога</span>
            </div>`;
        return;
    }

    els.cartItems.innerHTML = '';
    state.cart.forEach((item, index) => {
        const itemTotal = item.price_uah * item.quantity;
        const el = document.createElement('div');
        el.className = 'cart-item';
        el.innerHTML = `
            <div class="cart-item-header">
                <div class="cart-item-icon">
                    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                        <circle cx="12" cy="12" r="10" stroke="var(--accent)" stroke-width="2"/>
                        <text x="12" y="16" text-anchor="middle" font-size="8" font-weight="bold" fill="var(--accent)">UC</text>
                    </svg>
                </div>
                <div class="cart-item-info">
                    <div class="cart-item-name">${item.name}</div>
                    <div class="cart-item-uc">${item.uc_amount} UC × ${item.quantity}</div>
                </div>
            </div>
            <div class="cart-item-price-row">
                <div class="cart-item-unit">
                    <span>цена:</span>
                    <span class="cart-item-price">${formatPrice(itemTotal)} ₴</span>
                </div>
                <div class="cart-item-stepper">
                    <button class="stepper-btn-sm stepper-decrease" data-index="${index}" data-action="decrease" aria-label="Уменьшить">−</button>
                    <span class="stepper-value">${item.quantity}</span>
                    <button class="stepper-btn-sm stepper-increase" data-index="${index}" data-action="increase" aria-label="Увеличить">+</button>
                </div>
            </div>
            <button class="cart-item-remove" data-index="${index}" aria-label="Удалить" style="align-self: flex-end; background: none; border: none; color: var(--text-muted); font-size: 1.5rem; cursor: pointer; padding: 0; line-height: 1;">×</button>
        `;
        els.cartItems.appendChild(el);
    });

    els.cartItems.querySelectorAll('.stepper-btn-sm[data-index]').forEach(btn => {
        btn.addEventListener('click', (e) => {
            const index = parseInt(e.currentTarget.dataset.index, 10);
            const action = e.currentTarget.dataset.action;
            updateCartQuantity(index, action === 'increase' ? 1 : -1);
        });
    });

    els.cartItems.querySelectorAll('.cart-item-remove').forEach(btn => {
        btn.addEventListener('click', (e) => {
            const index = parseInt(e.currentTarget.dataset.index, 10);
            removeFromCart(index);
        });
    });
}

/* -------- Cart screen: PUBG ID, promo, tips, total -------- */
async function validatePubgId() {
    const value = els.pubgIdInput?.value?.trim() || '';
    const isValid = /^\d{5,12}$/.test(value);
    state.pubgId = value;

    if (value === '') {
        clearFieldError(els.pubgIdInput);
        if (els.pubgError) els.pubgError.textContent = '';
        if (els.pubgNickname) els.pubgNickname.textContent = '';
    } else if (!isValid) {
        setFieldError(els.pubgIdInput);
        if (els.pubgError) els.pubgError.textContent = 'PUBG ID должен содержать 5–12 цифр';
        if (els.pubgNickname) els.pubgNickname.textContent = '';
    } else {
        setFieldSuccess(els.pubgIdInput);
        if (els.pubgError) els.pubgError.textContent = '';
        // Lookup nickname from backend
        try {
            const response = await fetch(`${API_BASE}/api/users/lookup?pubg_id=${encodeURIComponent(value)}`);
            if (response.ok) {
                const data = await response.json();
                if (data.nickname && data.nickname !== value) {
                    if (els.pubgNickname) els.pubgNickname.textContent = `Никнейм найден: ${data.nickname}`;
                }
            }
        } catch (e) {
            // Silent fail - nickname is optional
        }
    }

    updateCartTotal();
    return isValid;
}

async function applyPromoCode() {
    const code = els?.promoCodeInput?.value?.trim().toUpperCase();
    if (!code) return;

    state.promoCode = null;
    state.promoDiscount = 0;

    try {
        const firstProductId = state.cart[0]?.product_id;

        const response = await fetch(`${API_BASE}/api/orders/validate-promo`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ code, product_id: firstProductId })
        });

        if (response.ok) {
            const data = await response.json();
            state.promoCode = code;
            state.promoDiscount = data.discount_amount || 0;
            els.promoCodeInput.classList.add('success');
            els.promoCodeInput.classList.remove('error');
            if (els.promoSuccess) els.promoSuccess.textContent = `Промокод применён! Скидка: ${formatPrice(data.discount_amount)} ₴`;
            if (els.promoError) els.promoError.textContent = '';
        } else {
            const error = await response.json();
            throw new Error(error.detail || 'Неверный промокод');
        }
    } catch (error) {
        els.promoCodeInput.classList.add('error');
        els.promoCodeInput.classList.remove('success');
        if (els.promoError) els.promoError.textContent = error.message;
        if (els.promoSuccess) els.promoSuccess.textContent = '';
    }

    updateCartTotal();
}

function selectTipPercent(percent) {
    state.tipPercent = Math.max(0, Math.min(100, percent));

    document.querySelectorAll('.tip-btn').forEach(btn => {
        btn.classList.toggle('active', parseInt(btn.dataset.tip, 10) === state.tipPercent);
    });
    if (els.tipsInput) els.tipsInput.value = state.tipPercent;

    updateCartTotal();
}

function updateCartTotal() {
    if (!state.cart.length) return;

    const basePrice = state.cart.reduce((sum, item) => sum + item.price_uah * item.quantity, 0);
    const tipAmount = basePrice * (state.tipPercent / 100);
    const promoAmount = state.promoDiscount;
    const total = Math.max(0, basePrice + tipAmount - promoAmount);

    if (els.cartTotalValue) els.cartTotalValue.textContent = `${formatPrice(total)} ₴`;
}

/* -------- Payment modal -------- */
function openPaymentModal() {
    if (!state.cart.length) {
        showToast('Корзина пуста', 'error');
        return;
    }
    if (!state.pubgId) {
        showToast('Укажите PUBG ID', 'error');
        return;
    }
    if (!/^\d{5,12}$/.test(state.pubgId)) {
        showToast('PUBG ID должен содержать 5–12 цифр', 'error');
        return;
    }

    state.selectedPaymentProvider = null;
    renderCheckoutPaymentMethods();
    updateCartTotal();

    els.paymentModal.classList.remove('hidden');
    els.paymentBackdrop.classList.remove('hidden');
}

function closePaymentModal() {
    els.paymentModal.classList.add('hidden');
    els.paymentBackdrop.classList.add('hidden');
}

const PAYMENT_METHOD_META = {
    liqpay: {
        name: 'Карта Украины (Visa / Mastercard)',
        desc: 'Visa / Mastercard, Google Pay и Apple Pay',
        icon: '💳',
        recommended: true,
    },
    monobank: {
        name: 'Монобанк / Приват24',
        desc: 'Оплата через приложение банка',
        icon: '🏦',
        recommended: false,
    },
    nowpayments: {
        name: 'Криптовалюта (USDT)',
        desc: 'USDT · TRC20 — точная сумма на странице оплаты провайдера',
        icon: '💎',
        recommended: false,
    },
    cryptocloud: {
        name: 'Криптовалюта (USDT)',
        desc: 'USDT · точная сумма на странице оплаты провайдера',
        icon: '💎',
        recommended: false,
    },
};

function updatePaymentBuyButton() {
    if (!els.paymentBuyBtn) return;
    const amount = getCartTotal();
    if (els.paymentTotalValue) {
        els.paymentTotalValue.textContent = `${formatPrice(amount)} ₴`;
    }
    const canPay = Boolean(state.selectedPaymentProvider) && state.cart.length > 0
        && /^\d{5,12}$/.test(state.pubgId || '') && amount > 0;
    els.paymentBuyBtn.disabled = !canPay;
    els.paymentBuyBtn.textContent = state.selectedPaymentProvider
        ? `Оплатить · ${formatPrice(amount)} ₴`
        : 'Выберите способ оплаты';
}

async function renderCheckoutPaymentMethods() {
    const methodsContainer = els.paymentMethods;
    const amount = getCartTotal();
    state.selectedPaymentProvider = null;
    updatePaymentBuyButton();

    let methods = [];
    try {
        const response = await fetch(`${API_BASE}/api/payment-methods/available`);
        if (response.ok) {
            const data = await response.json();
            methods = data.providers || [];
        }
    } catch (e) {
        console.warn('Failed to fetch payment methods:', e);
    }

    // Only providers actually configured on the backend (no client-side fallback list).
    methods = methods
        .filter(method => PAYMENT_METHOD_META[method.id])
        .map(method => ({ ...PAYMENT_METHOD_META[method.id], id: method.id }));

    if (!methods.length) {
        methodsContainer.innerHTML = `
            <div class="payment-methods-empty">
                Оплата временно недоступна. Обратитесь к администратору.
            </div>`;
        updatePaymentBuyButton();
        if (els.paymentBuyBtn) els.paymentBuyBtn.textContent = 'Оплата временно недоступна';
        return;
    }

    methodsContainer.innerHTML = methods.map(method => `
        <button type="button" class="payment-method-btn${method.recommended ? ' recommended' : ''}" data-provider="${method.id}" role="radio" aria-checked="false">
            <div class="payment-method-icon">${method.icon}</div>
            <div class="payment-method-info">
                <div class="payment-method-name-row">
                    <span class="payment-method-name">${method.name}</span>
                    ${method.recommended ? '<span class="payment-method-recommended">Рекомендуем</span>' : ''}
                </div>
                <div class="payment-method-desc">${method.desc}</div>
            </div>
            <div class="payment-method-price">${formatPrice(amount)} ₴</div>
            <div class="payment-method-radio" aria-hidden="true"></div>
        </button>
    `).join('');

    methodsContainer.querySelectorAll('.payment-method-btn').forEach(btn => {
        btn.addEventListener('click', () => selectPaymentMethod(btn.dataset.provider));
    });
    updatePaymentBuyButton();
}

function selectPaymentMethod(provider) {
    state.selectedPaymentProvider = provider;
    document.querySelectorAll('.payment-method-btn').forEach(btn => {
        const selected = btn.dataset.provider === provider;
        btn.classList.toggle('selected', selected);
        btn.setAttribute('aria-checked', selected ? 'true' : 'false');
    });
    updatePaymentBuyButton();
}

/* -------- Create order & payment -------- */
async function createOrderAndPay() {
    if (!state.cart.length) {
        showToast('Корзина пуста', 'error');
        return;
    }
    if (!state.pubgId) {
        showToast('Укажите PUBG ID', 'error');
        return;
    }
    if (!/^\d{5,12}$/.test(state.pubgId)) {
        showToast('PUBG ID должен содержать 5–12 цифр', 'error');
        return;
    }
    if (!state.selectedPaymentProvider) {
        showToast('Выберите способ оплаты', 'error');
        return;
    }

    const items = state.cart.map(item => ({
        product_id: item.product_id,
        quantity: item.custom_quantity || item.uc_amount,
    }));

    const basePrice = state.cart.reduce((sum, item) => sum + item.price_uah * item.quantity, 0);

    const orderData = {
        product_id: state.cart[0].product_id,
        pubg_id: state.pubgId,
        quantity: state.cart.reduce((sum, item) => sum + item.uc_amount * item.quantity, 0),
        tip: Math.round(basePrice * (state.tipPercent / 100) * 100) / 100,
        promo_code: state.promoCode,
        email: null,
        user_id: getUserId(),
        items: items,
    };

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

        await createPaymentForOrder(order.id, state.selectedPaymentProvider);
    } catch (error) {
        showToast(error.message, 'error');
    }
}

async function createPaymentForOrder(orderId, provider) {
    try {
        showToast('Создание платежа...', 'info');

        const response = await fetch(`${API_BASE}/api/orders/${orderId}/pay`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ provider })
        });

        if (!response.ok) {
            const error = await response.json().catch(() => ({}));
            if (response.status === 503) {
                throw new Error(error.detail || 'Этот способ оплаты временно недоступен. Попробуйте другой.');
            }
            throw new Error(error.detail || 'Ошибка создания платежа');
        }

        const payment = await response.json();
        state.orderData.payment_url = payment.payment_url;
        state.orderData.payment_id = payment.payment_id;
        state.orderData.payment_provider = provider;

        closePaymentModal();
        showStatusScreen(orderId);
    } catch (error) {
        showToast(error.message, 'error');
    }
}

/* -------- Order status screen -------- */
function showStatusScreen(orderId) {
    showScreen('status-screen');

    if (state.orderData) {
        els.detailOrderId.textContent = `#${state.orderData.id}`;
        els.detailPubg.textContent = state.pubgId;
        els.detailUc.textContent = `${state.orderData.quantity} UC`;
        els.detailAmount.textContent = `${formatPrice(state.orderData.total_amount)} ₴`;
        els.detailProvider.textContent = state.orderData.payment_provider?.toUpperCase() || '—';
    }
    els.statusSubtitle.textContent = `Заказ #${orderId}`;
    updateStatusUI(state.orderData?.status || 'pending');
    startStatusPolling(orderId);
}

function updateStatusUI(status) {
    const statusConfig = {
        pending: { iconClass: 'icon-pending', title: 'Ожидание оплаты', desc: 'Оплатите заказ выбранным способом', showPayBtn: !!state.orderData?.payment_url },
        paid: { iconClass: 'icon-paid', title: 'Оплачено!', desc: 'Админ вышлет UC в течение 5–30 минут', showPayBtn: false },
        delivering: { iconClass: 'icon-delivering', title: 'Выдача UC...', desc: 'Пополняем ваш счёт', showPayBtn: false },
        delivered: { iconClass: 'icon-delivered', title: 'UC зачислены!', desc: 'Проверьте баланс в игре. Спасибо за покупку!', showPayBtn: false },
        failed: { iconClass: 'icon-pending', title: 'Ошибка оплаты', desc: 'Оплата не прошла. Попробуйте снова.', showPayBtn: !!state.orderData?.payment_url },
        cancelled: { iconClass: 'icon-pending', title: 'Отменён', desc: 'Заказ был отменён.', showPayBtn: false },
    };

    const config = statusConfig[status] || statusConfig.pending;

    if (els.statusIcon) {
        const icons = els.statusIcon.querySelectorAll('svg');
        icons.forEach(icon => icon.style.display = 'none');
        const currentIcon = els.statusIcon.querySelector(`.${config.iconClass}`);
        if (currentIcon) currentIcon.style.display = 'block';
    }

    els.statusTitle.textContent = config.title;
    els.statusDescription.textContent = config.desc;

    if (els.payBtn) els.payBtn.style.display = config.showPayBtn ? 'flex' : 'none';

    const statuses = ['pending', 'paid', 'delivering', 'delivered'];
    const currentIndex = statuses.indexOf(status);

    statuses.forEach((s, i) => {
        const stepEl = document.querySelector(`.progress-step[data-step="${i + 1}"]`);
        if (!stepEl) return;
        stepEl.classList.remove('active', 'completed');
        if (i < currentIndex) stepEl.classList.add('completed');
        else if (i === currentIndex) stepEl.classList.add('active');
    });

    const timeMap = { pending: '1', paid: '2', delivering: '3', delivered: '4' };
    const timeEl = timeMap[status] ? document.getElementById(`time-${timeMap[status]}`) : null;
    if (timeEl && (timeEl.textContent === '—' || !timeEl.textContent.trim())) {
        timeEl.textContent = new Date().toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
    }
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
                        if (order.status === 'delivered' && tg.HapticFeedback) tg.HapticFeedback.notificationOccurred('success');
                        else if (order.status === 'failed' && tg.HapticFeedback) tg.HapticFeedback.notificationOccurred('error');
                    } catch (e) { /* ignore */ }
                }
            }
        } catch (error) {
            console.error('Polling error:', error);
        }
    }, 5000);
}

/* -------- Profile screen -------- */
async function showProfileScreen() {
    showScreen('profile-screen');
    await loadProfileData();
}

async function loadProfileData() {
    const userId = getUserId();
    if (!userId) {
        if (els.profileName) els.profileName.textContent = 'Не авторизован';
        if (els.profileId) els.profileId.textContent = 'ID: —';
        return;
    }

    try {
        const baseUrl = API_BASE.replace('/app', '');

        const userResponse = await fetch(`${baseUrl}/api/users/${userId}`);
        if (userResponse.ok) {
            const user = await userResponse.json();
            if (els.profileName) els.profileName.textContent = user.first_name || user.username || 'Игрок';
            if (els.profileId) els.profileId.textContent = `ID: ${userId}`;
        } else {
            if (els.profileName) els.profileName.textContent = 'Игрок';
            if (els.profileId) els.profileId.textContent = `ID: ${userId}`;
        }

        const botUsername = 'vendetta_uc_bot';
        const referralLink = `https://t.me/${botUsername}?startapp=ref_${userId}`;
        if (els.referralLink) els.referralLink.value = referralLink;

        // Populate profile stats
        if (els.ordersCount) els.ordersCount.textContent = state.userStats.orders;
        if (els.spentTotal) els.spentTotal.textContent = `${state.userStats.totalSpent || 0} ₴`;
        if (els.referralBalls) els.referralBalls.textContent = state.userStats.referral_uc || 0;
        if (els.referralCount) els.referralCount.textContent = state.userStats.referrals || 0;
        if (els.profileFirstPurchase && state.userStats.firstPurchase) {
            els.profileFirstPurchase.textContent = `Дата первой покупки: ${state.userStats.firstPurchase}`;
        }

        await loadOrderHistory(userId);
    } catch (error) {
        console.error('Profile load error:', error);
        if (els.profileName) els.profileName.textContent = 'Ошибка загрузки';
        if (els.profileId) els.profileId.textContent = `ID: ${userId}`;
    }
}

async function loadOrderHistory(userId) {
    try {
        const baseUrl = API_BASE.replace('/app', '');
        const response = await fetch(`${baseUrl}/api/orders/user/${userId}`);

        if (!response.ok) {
            if (els.orderHistory) els.orderHistory.innerHTML = '<div style="text-align:center; padding: 40px;">Не удалось загрузить заказы</div>';
            return;
        }

        const orders = await response.json();

        if (!orders.length) {
            if (els.orderHistory) els.orderHistory.innerHTML = '<div style="text-align:center; padding: 40px;">Заказов пока нет</div>';
            return;
        }

        if (els.orderHistory) {
            els.orderHistory.innerHTML = orders.slice(0, 20).map(order => {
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
                            <div class="order-history-top">
                                <div class="order-history-id">Заказ #${order.id}</div>
                                <span class="order-history-status ${order.status}">${statusLabels[order.status] || order.status}</span>
                            </div>
                            <div class="order-history-bottom">
                                <span class="order-history-uc">${order.quantity} UC</span>
                                <span class="order-history-amount">${(order.total_amount || 0).toFixed(2)} ₴</span>
                                <span class="order-history-date">${new Date(order.created_at).toLocaleDateString('ru-RU')}</span>
                            </div>
                        </div>
                    </div>
                `;
            }).join('');
        }
    } catch (error) {
        console.error('Order history load error:', error);
        if (els.orderHistory) els.orderHistory.innerHTML = '<div style="text-align:center; padding: 40px;">Ошибка загрузки</div>';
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

/* -------- Category Strip (horizontal scroll) -------- */
function renderCategoryStrip() {
    if (!els.categoryStrip) return;

    const categories = [
        { id: 'uc', label: 'UC', icon: '💎', active: true },
        { id: 'bentley', label: 'Bentley', icon: '🚗', active: false },
        { id: 'x-suit', label: 'X-Suit', icon: '✨', active: false },
    ];

    els.categoryStrip.innerHTML = categories.map(cat => `
        <button class="cat-chip${cat.active ? ' active' : ''}" data-category="${cat.id}" role="tab" aria-selected="${cat.active}" aria-label="${cat.label}">
            <span>${cat.icon}</span>
            <span>${cat.label}</span>
        </button>
    `).join('');

    // Add click handlers
    els.categoryStrip.querySelectorAll('.cat-chip').forEach(chip => {
        chip.addEventListener('click', () => {
            // Only UC is functional for now - show toast for others
            const catId = chip.dataset.category;
            if (catId !== 'uc') {
                showToast(`${chip.querySelector('span:last-child').textContent} — скоро`, 'info');
            }
            // Visual feedback only
            els.categoryStrip.querySelectorAll('.cat-chip').forEach(c => c.classList.remove('active'));
            chip.classList.add('active');
        });
    });
}

/* -------- PWA Installation -------- */
function checkPwaInstall() {
    window.addEventListener('beforeinstallprompt', (e) => {
        e.preventDefault();
        state.deferredPrompt = e;
        if (els.pwaInstallBtnProfile) els.pwaInstallBtnProfile.classList.remove('hidden');
    });

    if (navigator.standalone === false && /iPhone|iPad|iPod/.test(navigator.userAgent)) {
        if (els.pwaInstallBtnProfile) els.pwaInstallBtnProfile.classList.remove('hidden');
    }
}

function promptPwaInstall() {
    if (state.deferredPrompt) {
        state.deferredPrompt.prompt();
        state.deferredPrompt.userChoice.then((choiceResult) => {
            if (choiceResult.outcome === 'accepted') {
                showToast('Приложение установлено!', 'success');
            }
            state.deferredPrompt = null;
            if (els.pwaInstallBtnProfile) els.pwaInstallBtnProfile.classList.add('hidden');
        });
    } else if (/iPhone|iPad|iPod/.test(navigator.userAgent)) {
        showToast('Для установки: нажмите "Поделиться" → "На экран "Домой"', 'info');
    }
}

// Toast
function showToast(message, type = 'info') {
    const container = document.getElementById('toast-container');
    if (!container) return;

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
        toast.classList.add('removing');
        setTimeout(() => toast.remove(), 300);
    }, 4000);
}

window.showToast = window.showToast || showToast;

const style = document.createElement('style');
style.textContent = `
    @keyframes spin { to { transform: rotate(360deg); } }
    .spinning { animation: spin 0.8s linear infinite; }
`;
document.head.appendChild(style);

window.ucShop = { state, API_BASE };